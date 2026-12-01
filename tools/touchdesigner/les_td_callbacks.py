"""LES v2 local Web Server DAT callbacks. Preview only; no physical output."""

import base64
import binascii
import json
import math
import time

PROTOCOL = 'les-td/2'
MAX_BYTES = 2_000_000
MAX_SLOTS = 10_000
TICK_MS = 100
STATE_KEY = 'les_td_state_v2'
EPOCH_KEY = 'les_td_tick_epoch_v2'


def _send(dat, client, payload):
    dat.webSocketSendText(client, json.dumps(payload, separators=(',', ':')))


def _clients(dat):
    clients = dat.fetch(STATE_KEY, None)
    if clients is None:
        clients = {}
        dat.store(STATE_KEY, clients)
    return clients


def _fnv32(value):
    digest = 2166136261
    for byte in value.encode('utf-8'):
        digest = ((digest ^ byte) * 16777619) & 0xffffffff
    return 'fnv1a32:%08x' % digest


def _valid_position(value):
    return value is None or (isinstance(value, dict) and all(
        type(value.get(axis)) in (int, float) and math.isfinite(value[axis])
        for axis in ('x', 'y', 'z')))


def _valid_layout(message):
    elements = message.get('elements')
    canonical = message.get('canonical')
    if (not isinstance(elements, list) or len(elements) > MAX_SLOTS or
            not isinstance(canonical, str) or len(canonical.encode('utf-8')) > MAX_BYTES or
            message.get('coordinateSystem') != 'metres-y-up' or
            not isinstance(message.get('layoutId'), str) or
            _fnv32(canonical) != message.get('hash')):
        return False
    try:
        decoded = json.loads(canonical)
    except (TypeError, ValueError):
        return False
    if decoded != {'schema': PROTOCOL, 'elements': elements}:
        return False
    ids, strips, signs = set(), {}, set()
    for item in elements:
        if not isinstance(item, dict) or not isinstance(item.get('id'), str) or item['id'] in ids:
            return False
        ids.add(item['id'])
        if not _valid_position(item.get('position')):
            return False
        if item.get('kind') == 'pixel':
            strip = item.get('stripId')
            address = item.get('physicalAddress')
            if not isinstance(strip, str) or type(address) is not int or not 1 <= address <= 100:
                return False
            strips.setdefault(strip, []).append(address)
        elif item.get('kind') == 'sign-preview':
            sign = item.get('objectId')
            if (item.get('stripId') is not None or item.get('physicalAddress') is not None or
                    not isinstance(sign, str) or sign in signs):
                return False
            signs.add(sign)
        else:
            return False
    return all(len(addresses) == 100 and set(addresses) == set(range(1, 101))
               for addresses in strips.values())


def onHTTPRequest(dat, request, response):
    response['statusCode'] = 200
    response['statusReason'] = 'OK'
    response['content-type'] = 'text/plain; charset=utf-8'
    response['data'] = 'LES TD local preview; WebSocket only'
    return response


def onWebSocketOpen(dat, client, uri):
    _clients(dat)[client] = {'session': None, 'layout': None, 'seq': 0,
                             'started': time.monotonic(), 'lastHeartbeat': 0,
                             'stopped': False, 'uri': uri}
    return


def onWebSocketClose(dat, client):
    state = _clients(dat).pop(client, None)
    last = dat.fetch('les_music', None)
    if state and last and last['sessionId'] == state['session']:
        dat.store('les_music', None)
    return


def onWebSocketReceiveText(dat, client, data):
    if not isinstance(data, str) or len(data.encode('utf-8')) > MAX_BYTES:
        return
    state = _clients(dat).get(client)
    if state is None:
        return
    try:
        message = json.loads(data)
    except (TypeError, ValueError):
        return
    if not isinstance(message, dict):
        return
    kind = message.get('type')
    if kind == 'hello':
        session = message.get('sessionId')
        if message.get('protocol') != PROTOCOL or not isinstance(session, str) or not session:
            return
        capabilities = message.get('capabilities')
        music = isinstance(capabilities, list) and 'music-source' in capabilities
        state.update(session=session, layout=None, seq=0, stopped=False, music=music,
                     started=time.monotonic(), lastHeartbeat=0)
        _send(dat, client, {'type': 'welcome', 'acceptedProtocol': PROTOCOL,
                            'sessionId': session, 'frameMode': 'full-rgb8',
                            'heartbeatMs': 1000, 'capabilities': ['music-source'] if music else []})
        return
    if message.get('sessionId') != state['session'] or state['session'] is None:
        return
    if kind == 'layout':
        if not _valid_layout(message):
            return
        state.update(layout=message, seq=0, stopped=False, started=time.monotonic())
        _send(dat, client, {'type': 'layoutAck', 'sessionId': state['session'],
                            'layoutId': message['layoutId'], 'hash': message['hash'],
                            'acceptedCount': len(message['elements'])})
    elif kind == 'musicFrame' and state.get('music') and state['layout'] and not state['stopped']:
        layout = state['layout']
        seq = message.get('seq')
        if (message.get('layoutId') != layout['layoutId'] or type(seq) is not int or seq <= state['seq']
                or type(message.get('playing')) is not bool):
            return
        for name in ('bass', 'energy', 'speed', 'time', 'phase'):
            value = message.get(name)
            if type(value) not in (int, float) or not math.isfinite(value):
                return
        if any(not message.get(key) or not _valid_position(message[key]) for key in ('position', 'target')):
            return
        try:
            rgb = base64.b64decode(message['rgb8'], validate=True)
        except (KeyError, TypeError, ValueError, binascii.Error):
            return
        if len(rgb) != 3 * len(layout['elements']):
            return
        frame = {key: message[key] for key in ('sessionId', 'layoutId', 'seq', 'playing', 'bass',
                                                 'energy', 'speed', 'time', 'phase', 'position', 'target')}
        frame.update(rgb8=rgb, elements=layout['elements'])
        dat.store('les_music', frame)
        state['seq'] = seq
        _send(dat, client, {'type': 'musicAck', 'seq': seq, 'sessionId': state['session'],
                            'layoutId': layout['layoutId']})
    elif kind == 'command' and message.get('command') == 'stop-preview':
        state['stopped'] = True
        _send(dat, client, {'type': 'commandAck', 'sessionId': state['session'],
                            'commandId': message.get('commandId'), 'result': 'stopped'})
    return


def _colors(layout, elapsed):
    phase = int(elapsed // 5) % 4  # static, grouped, spatial wave, black
    colors = []
    for index, element in enumerate(layout['elements']):
        position = element.get('position')
        if element.get('status') != 'used' or position is None or phase == 3:
            colors.append([0, 0, 0])
        elif phase == 0:
            colors.append([55, 145, 255])
        elif phase == 1:
            colors.append([55, 145, 255] if (index // 10) % 4 == int(elapsed * 2) % 4 else [0, 0, 0])
        else:
            value = int(255 * (0.5 + 0.5 * math.sin(position['x'] * 3 - elapsed * 3)))
            colors.append([value // 4, value // 2, value])
    return colors


def _schedule(dat, epoch):
    callbacks = dat.parent().op('les_td_callbacks')
    run("op(%r).module.tick(%d)" % (callbacks.path, epoch),
        delayMilliSeconds=TICK_MS, wallTime=True)


def tick(epoch):
    dat = parent().op('les_td_webserver')
    if dat is None or not dat.par.active.eval() or dat.fetch(EPOCH_KEY, 0) != epoch:
        return
    now = time.monotonic()
    for client, state in list(_clients(dat).items()):
        layout = state['layout']
        if layout is None or state['stopped'] or state.get('music'):
            continue
        elapsed = now - state['started']
        state['seq'] += 1
        _send(dat, client, {'type': 'frame', 'sessionId': state['session'],
                            'layoutId': layout['layoutId'], 'seq': state['seq'],
                            'encoding': 'rgb8', 'colors': _colors(layout, elapsed)})
        if now - state['lastHeartbeat'] >= 1:
            state['lastHeartbeat'] = now
            _send(dat, client, {'type': 'heartbeat', 'sessionId': state['session'],
                                'streamState': 'streaming', 'lastSeq': state['seq']})
    _schedule(dat, epoch)


def onServerStart(dat):
    epoch = dat.fetch(EPOCH_KEY, 0) + 1
    dat.store(EPOCH_KEY, epoch)
    _clients(dat).clear()
    _schedule(dat, epoch)
    return


def onServerStop(dat):
    dat.store('les_music', None)
    dat.store(EPOCH_KEY, dat.fetch(EPOCH_KEY, 0) + 1)
    _clients(dat).clear()
    return
