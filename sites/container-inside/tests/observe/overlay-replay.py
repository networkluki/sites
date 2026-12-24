"""Plays the cases from overlay-cases.mjs on a real overlayfs and writes down what the kernel did.

Run it in namespaces of its own; it mounts only there:
  unshare -Urm python3 overlay-replay.py cases.json > overlay-replay.json
In a user namespace overlayfs keeps its notes in user.overlay.* instead of trusted.overlay.* (userxattr).
"""
import json, os, platform, shutil, stat, subprocess, sys, tempfile

cases = json.load(open(sys.argv[1]))
base = tempfile.mkdtemp(prefix="overlay-")
subprocess.run(["mount", "-t", "tmpfs", "replay", base], check=True)

def dump(root):
    out = []
    for folder, names, files in os.walk(root):
        for name in names + files:
            full = os.path.join(folder, name); path = full[len(root):]; info = os.lstat(full)
            if stat.S_ISCHR(info.st_mode) and info.st_rdev == 0: out.append(f"w {path}")
            elif stat.S_ISDIR(info.st_mode):
                try: opaque = os.getxattr(full, "user.overlay.opaque") == b"y"
                except OSError: opaque = False
                out.append(f"{'o' if opaque else 'd'} {path}")
            else: out.append(f"f {path} {info.st_size}")
    return sorted(out, key=lambda line: line.split()[1])

results = []
for number, case in enumerate(cases):
    here = f"{base}/{number}"; os.makedirs(f"{here}/merged"); lower = []
    for i, files in enumerate(case["layers"]):  # listed top first
        root = f"{here}/lower{i}"; os.makedirs(root); lower.append(root)
        for path, text in files.items():
            os.makedirs(root + (path if text is None else os.path.dirname(path)), exist_ok=True)
            if text is not None: open(root + path, "w").write(text)
    uppers = 0
    def mount():
        global upper
        upper = f"{here}/upper{uppers}"; work = f"{here}/work{uppers}"; os.makedirs(upper); os.makedirs(work)
        subprocess.run(["mount", "-t", "overlay", "overlay", "-o", f"userxattr,lowerdir={':'.join(lower)},upperdir={upper},workdir={work}", f"{here}/merged"], check=True)
    mount(); done = []; layers = []
    for step in case["steps"]:
        op = step[0]; path = f"{here}/merged{step[1]}" if len(step) > 1 else ""
        try:
            if op == "commit":  # the upper layer becomes the top layer of an image
                layers.append(dump(upper)); subprocess.run(["umount", f"{here}/merged"], check=True); lower.insert(0, upper); uppers += 1; mount()
            elif op == "read": open(path).read()
            elif op == "append": f = open(path, "r+"); f.seek(0, 2); f.write(step[2]); f.close()
            elif op == "write": f = open(path, "x"); f.write(step[2]); f.close()
            elif op == "mkdir": os.mkdir(path)
            elif op == "rm": os.unlink(path)
            elif op == "rmdir": os.stat(path); shutil.rmtree(path)
            done.append("y")
        except OSError: done.append("n")
    results.append({"done": "".join(done), "layers": layers, "upper": dump(upper), "merged": dump(f"{here}/merged")})
    subprocess.run(["umount", f"{here}/merged"], check=True)
json.dump({"kernel": f"Linux {platform.release().split('-')[0]}, overlayfs in a user namespace (userxattr)", "results": results}, sys.stdout, separators=(",", ":"))
