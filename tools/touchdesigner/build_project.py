"""Run in TouchDesigner Textport to add the LES local preview server to a new project.

    exec(open('/absolute/path/to/tools/touchdesigner/build_project.py').read())
    build('/absolute/path/to/tools/touchdesigner')

This does not save the .toe or connect to physical hardware.
"""

from pathlib import Path


def build(source_dir, parent_path='/project1', activate=True):
    source = Path(source_dir).expanduser().resolve()
    callback_file = source / 'les_td_callbacks.py'
    if not callback_file.is_file():
        raise FileNotFoundError(callback_file)
    container = op(parent_path)
    if container is None:
        raise ValueError('TouchDesigner component not found: ' + parent_path)
    if container.op('les_td_webserver') or container.op('les_td_callbacks'):
        raise RuntimeError('LES nodes already exist; inspect the current project before rebuilding')

    # Create callbacks first so Active never starts an unhandled server.
    callbacks = container.create(textDAT, 'les_td_callbacks')
    callbacks.text = callback_file.read_text(encoding='utf-8')
    callbacks.nodeX = 0
    callbacks.nodeY = 0
    server = container.create(webserverDAT, 'les_td_webserver')
    server.nodeX = -250
    server.nodeY = 0
    server.par.active.val = False
    server.par.port.val = 9980
    local_address = getattr(server.par, 'localaddress', None)
    if local_address is None:
        raise RuntimeError('This TouchDesigner build has no Web Server DAT Local Address parameter; leave the server inactive and use a current build')
    local_address.val = '127.0.0.1'
    server.par.secure.val = False
    server.par.callbacks.val = callbacks.path
    if activate:
        server.par.active.val = True
    print('LES preview server:', server.path, 'ws://127.0.0.1:9980', 'active=' + str(activate))
    print('Save the new TouchDesigner project manually as les-td-test.toe after checking DAT errors.')
    return server
