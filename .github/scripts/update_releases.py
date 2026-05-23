import json, os, sys

version   = os.environ['RELEASE_VERSION']
today     = os.environ['RELEASE_DATE']
subject   = os.environ.get('TAG_SUBJECT', '').strip()
body      = os.environ.get('TAG_BODY', '').strip()

notes = [line.strip() for line in body.splitlines() if line.strip()]
if not notes:
    notes = [subject] if subject else ['Release ' + version]

highlights = subject if subject else 'Release ' + version

path = 'website/releases.json'
with open(path) as f:
    data = json.load(f)

# Avoid duplicates on workflow re-run
data['releases'] = [r for r in data['releases'] if r['version'] != version]
data['releases'].insert(0, {
    'version':    version,
    'date':       today,
    'highlights': highlights,
    'notes':      notes,
})

with open(path, 'w') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print('Prepended v' + version + ' to releases.json with ' + str(len(notes)) + ' note(s)')
