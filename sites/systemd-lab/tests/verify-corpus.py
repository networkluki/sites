#!/usr/bin/env python3
"""Give every setting with good and bad values to real `systemd-analyze verify` programs and write a fixture.

usage: verify-corpus.py <out.json> <directives.js> <version>=<program> ...

The answer for one setting and value is one digit per version, in the order of `versions`: 0 = nothing said,
1 = a remark about the line and the unit still loads, 2 = the unit is refused at this line.
The units never run: verify only loads them.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

POOL = {
    "bool": "yes no true false 1 0 on off y n t f YES True maybe 2 ||enabled",
    "sec": "5||5s||1min 30s||infinity||1h||500ms||2d||-1||5x||1.5s||.5||5.||1:30||10 sec||1M||0||1month||12.5||5 5||1h 30||99999999999999999999||''||3us||7 parsecs||1y 2w",
    "unit_deps": "%f.service||%t.service||%n||%j.service||network-online.target||a.service b.service||foo||foo.service,bar.service||%i.service||x@.service||x@1.service||postgresql.service||/etc/x||a.service bad name||foo.svc||-.mount||''||\"a.service\"||%n||syslog.target network.target||%H.service||a\\x2db.service||$x.service",
    "unit_condition_path": "/etc/x||!/etc/x||||/etc/x|| |!/etc/x||etc/x||| etc||/a/../b||/a//b/||%E/x||''||! /x",
    "unit_condition_string": "yes||!yes||||yes||''||a b||%H||x",
    "unit_path_printf": "/srv/x||srv/x||/srv/../x||/srv//x/||''||%S/x||%z/x||/srv/%z||~||/||/a/./b||./x",
    "unsigned": "0||1||5||-1||4294967295||4294967296||0x10||010||08||1.5||ten||''||+3|| 7||0b11||0o17",
    "int": "0||-5||5||-2147483649||x||''||+5||2147483648",
    "long": "10||-1||x||9223372036854775807||9223372036854775808||''",
    "mode": "0755||755||0644||8||0888||07777||17777||rwx||''||0||00000755||+755",
    "signal": "SIGTERM||TERM||SIGINT||15||SIGFOO||sigterm||RTMIN+3||SIGRTMIN+3||SIGRTMAX-1||0||65||64||''||KILL||SIGRTMIN||RTMIN+31||CLD||SIGPOLL||IOT||1x",
    "memory_limit": "512M||1G||infinity||50%||0||1.5G||10K||x||-1||100B||1G500M||500M1G||12.5%||101%||''||1 G||5T||1GB||100%||0.01%||1e3||8E||16E||0%||1024",
    "cpu_quota": "50%||200%||0%||20||x%||''||12.5%||infinity||100||-5%||50 %||0.01%||12.345%||5‰||1000000%||3000000000%",
    "tasks_max": "100||infinity||0||50%||''||x||-1||0%||4096||101%||0x10||12.5%",
    "cg_cpu_weight": "100||idle||0||10000||10001||''||x||1",
    "cg_weight": "100||idle||0||10000||10001||''||x||1||0x64",
    "rlimit": "1024||infinity||1024:2048||2048:1024||1K||1M:2M||x||''||5s||-5||+5||-5:5||10:||:10||1:2:3||1min||20||40||41||1.5K||0x10||1024:infinity||infinity:1024||-21||+19",
    "service_type": "simple||exec||forking||oneshot||dbus||notify||notify-reload||idle||Simple||daemon||''",
    "service_restart": "no||always||on-failure||on-success||on-abnormal||on-watchdog||on-abort||yes||never||''||true",
    "service_restart_mode": "normal||direct||debug||x||''",
    "service_exit_type": "main||cgroup||x||''",
    "service_timeout_failure_mode": "terminate||abort||kill||x||''",
    "notify_access": "none||main||exec||all||yes||''",
    "kill_mode": "control-group||process||mixed||none||all||''",
    "emergency_action": "none||reboot||reboot-force||poweroff||exit||soft-reboot||halt||x||''||kexec",
    "job_mode": "fail||replace||isolate||x||''||lenient||flush",
    "job_mode_isolate": "yes||no||x||''",
    "oom_policy": "continue||stop||kill||x||''",
    "collect_mode": "inactive||inactive-or-failed||x||''",
    "exec_preserve_mode": "no||yes||restart||on-success||true||x||''",
    "exec": "/bin/true||/bin/true a b||bin/true||true||./true||-/bin/true||@/bin/true x||+/bin/true||!/bin/true||!!/bin/true||:/bin/true $X||-bin/true||/bin/||/||/bin/true 'a b||/bin/true \"a b\"||/bin/true a\\qb||/bin/true ; /bin/false||/bin/true \\; x||/bin/true;||; /bin/true||''||-||@||@/bin/true||-@/bin/true x||+!/bin/true||/bin/true | /bin/cat||/bin/true > /tmp/x||/bin/true && /bin/false||/bin/sh -c 'a | b'||%h/bin/x||/bin/true %z||/bin/true %||/bin/true \\x41||'/bin/true' x||/bin/tr\"ue\"||\"/bin/a b\" c||/bin/../bin/true||--/bin/true||++/bin/true|||echo hi||-|echo hi||/bin/true ;||~/bin/x||$HOME/x||/bin/true \"x\\ny\"||/bin/true \\101||/bin/true \\x00||-/bin/true 'x||'x||-'x",
    "namespace_path_strv": "/srv||/srv /var/x||srv||-/srv||+/srv||-+/srv||/srv srv||''||/a/../b||\"/srv/a b\"||'/srv||%S/x||/",
    "bind_paths": "/a||/a:/b||/a:/b:rbind||/a:/b:norbind||/a:/b:ro||a:/b||/a:b||/a:||-/a:/b||/a:/b /c:/d||''||/a:/b:||/a /b c||:/b||/a:/b:norbind,x||%S/a:/b",
    "temporary_filesystems": "/a||/a:ro||/a:ro,size=1M /b||a||''||/a/../b||:/x||'/a",
    "exec_directories": "app||app/x||/var/lib/app||app app2||private||private/x||app:link||app::ro||app:link:ro||app:/link||../x||''||%N||app:link:rw||a..b||'app||app/||.",
    "path_spec": "/srv||srv||/srv/../x||''||/srv/*||%S/x||/srv /b",
    "user_group_compat": "root||app||www-data||1000||0||-1||a b||a:b||a/b||''||nobody||65535||4294967295||App||_x||.x||%i||99999999999||01000||a@b||x$||-x||åäö||a.b||1a||1000a||..|| ||4294967294||systemd-network",
    "user_group_strv_compat": "adm||adm ssl-cert||a:b||''||1000||a b c||-1",
    "set_status": "0||1 2||SIGTERM||143 TERM||x||256||''||SUCCESS||TEMPFAIL||EXEC 200||-1||exited||0x5||DATAERR 250 SIGKILL",
    "exit_status": "0||5||255||256||x||''||-1||SUCCESS",
    "exec_output": "journal||null||inherit||syslog||syslog+console||file:/var/log/x||append:/var/log/x||truncate:/x||file:x||x||''||fd:out||tty||kmsg||socket||journal+console||fd||file:||fd:||/var/log/x||append:%L/x||fd:a:b",
    "exec_input": "null||tty||socket||data||file:/x||file:x||fd:in||x||''||journal||tty-force||tty-graceful||fd",
    "log_level": "info||debug||err||7||8||x||''||error||warning||INFO",
    "log_facility": "daemon||local0||x||''||3||auth||local9",
    "capability_set": "CAP_NET_BIND_SERVICE||cap_net_bind_service||CAP_CHOWN CAP_KILL||~CAP_SYS_ADMIN||CAP_FOO||''||NET_ADMIN||~||CAP_CHOWN,CAP_KILL||all||10||63||CAP_BPF CAP_NET_ADMIN||~CAP_X CAP_KILL||41||0||62",
    "load_credential": "db:/etc/x||db||db:x||db:etc/x||:x||''||a/b:/x||db:/a/../b||db:||d b:/x||db:/a//b||db:/x:y",
    "set_credential": "db:secret||db||db:||:x||''||a/b:x||db:a b||db:\\x41",
    "import_credential": "db||db.*||*||a/b||''||db:x||d*b||db?||[a]||a*b*",
    "in_addr_prefixes": "any||localhost||10.0.0.0/8||192.168.1.1||::1||fe80::/10||x||''||10.0.0.0/33||10.0.0.0/8 any||link-local multicast||300.1.1.1||10.0.0||any,localhost||2001:db8::/129||010.0.0.1||::ffff:1.2.3.4/128||1::2::3||0.0.0.0/0||::/0||10.0.0.0/",
    "working_directory": "/srv||~||-/srv||srv||-srv||''||/srv/../x||%h||-~||/srv//a/||-||%S/app||~/x",
    "exec_nice": "0||10||-20||19||20||-21||x||''",
    "exec_oom_score_adjust": "0||-1000||1000||1001||x||''||-1001",
    "exec_io_class": "best-effort||idle||realtime||none||x||''||2||4",
    "exec_io_priority": "0||7||8||x||''||-1",
    "exec_cpu_sched_policy": "other||batch||fifo||rr||idle||x||''||ext",
    "environ": "A=1||A=1 B=2||\"A=a b\"||A||1A=1||A=||''||A=1 B||=x||A-B=1||A='b||A=\"x\\ny\"||A.B=1||A=%H||A=$B||A=%z||'A=1' \"B=2\"||A=a\\qb||A=\\x41",
    "unit_env_file": "/etc/x||-/etc/x||etc/x||''||-etc/x||/etc/../x||%E/x||/etc/*.env||- /etc/x||/etc/x y||/etc//x",
    "pass_environ": "A||A B||1A||A=1||''||A-B||A B-C",
    "unset_environ": "A||A=1||1A||''||A B=2||A-B",
    "exec_keyring_mode": "inherit||private||shared||x||''",
    "protect_proc": "default||noaccess||invisible||ptraceable||yes||''",
    "proc_subset": "all||pid||x||''",
    "syscall_filter": "@system-service||~@mount||read write||@foo||readd||@system-service:EPERM||~@mount:EPERM||~read:EPERM write||''||~||read:kill||~read:kill||read,write||~@privileged @resources||@known||~read:5000||~read:5||~read:EFOO||~read:||:EPERM||chown32||mseal||~@clock:ENOSYS",
    "syscall_archs": "native||native,x86||x86-64||x86 native||x||''||amd64",
    "syscall_errno": "EPERM||kill||5||5000||x||''||0||EFOO||eperm",
    "syscall_log": "@system-service||~read||x||''",
    "restrict_namespaces": "yes||no||net||~net||user mnt||x||''||~user pid||time||~||all||uts,ipc",
    "address_families": "AF_INET||AF_INET AF_INET6||AF_UNIX||none||~AF_PACKET||AF_FOO||''||inet||AF_INET,AF_INET6||~||any||AF_LOCAL||af_inet",
    "protect_system": "yes||no||full||strict||true||x||''||1||Full",
    "protect_home": "yes||no||read-only||tmpfs||true||x||''||readonly",
    "private_tmp": "yes||no||connected||disconnected||x||''||true",
    "private_users": "yes||no||self||identity||full||x||''||managed",
    "private_pids": "yes||no||x||''",
    "private_bpf": "yes||no||x||''",
    "protect_control_groups": "yes||no||private||strict||x||''",
    "protect_hostname": "yes||no||private||x||''||yes:foo||private:foo||no:foo",
    "unit_slice": "app.slice||app||x.service||a-b.slice||''||a@.slice||-.slice||a--b.slice||-a.slice||system.slice||a-.slice",
    "device_allow": "/dev/null rw||/dev/null||char-tty rw||block-loop rwm||x||/dev/null x||''||/tmp/x r||/dev/null  rw||/dev/net/tun rwm||/dev/../x||char-*||/dev||/dev/",
    "device_policy": "auto||closed||strict||x||''",
    "delegate": "yes||no||cpu||cpu memory||x||''||pids cpuset io",
    "exec_secure_bits": "keep-caps||noroot noroot-locked||x||''",
    "documentation": "https://example.com/||man:x(8)||x||''||file:/x||http://a https://b||file:///x||info:x||ftp://x||https://||man:",
    "pid_file": "/run/x.pid||x.pid||/var/run/x.pid||''||/run/../x||../x||%t/x.pid",
    "bus_name": "org.example.%p||org.example.App||x||''||org.freedesktop.DBus||org.1x||:1.5||a.b-c||a..b||.a.b",
    "trigger_unit": "b.service||t.service||x||''||b.target||b@.service||b@1.service||t.timer||b.service c.service",
    "socket_service": "b.service||b.target||x||''||b@1.service",
    "service_sockets": "b.socket||b.socket c.socket||b.service||''||x",
    "fdname": "http||a b||a:b||''||%p",
    "socket_bind": "default||both||ipv6-only||yes||no||x||''",
    "socket_protocol": "sctp||udplite||tcp||''",
    "socket_listen": "80||8080||0.0.0.0:80||127.0.0.1:8080||[::1]:80||[::]:80||/run/x.sock||run/x.sock||@abstract||0||65536||x||''||localhost:80||/var/run/x.sock||:80||*:80||::1||[::1]||10.0.0.1||%t/x.sock||80 81||/run/a/../b||tcp:80||0x50||080||@||[fe80::1%lo]:80||/dev/x||/proc/x",
    "timer": "",
    "iec_size": "64K||1M||x||''||0||-1||8388608",
    "managed_oom_mode": "auto||kill||x||''",
    "managed_oom_preference": "none||avoid||omit||x||''",
    "exec_mount_propagation_flag": "shared||slave||private||x||''",
    "exec_utmp_mode": "init||login||user||x||''",
    "unit_cpu_set": "0||0-3||0 1||x||''||0,2",
    "exec_cpu_affinity": "0||0-3||0 1||x||''||0,2||numa",
    "unit_requires_mounts_for": "/srv||/srv /var||srv||''||/a/../b||\"/a b\"",
    "unit_string_printf": "%a %b||%d||%e||%f %g %h||%k||%l %m %o %q||%r||%s %t %u %v %w||%x||%y %Y||%A %B %C %D %E||%F||%G||%H %I %J %L %M %N %P %S %T %U %V %W||%K||%O||%Q||%R||%X||%Z||%1||%_ %- 5%||hello||''||%n||%H||%z||a \"b\"||åäö",
}
CALENDARS = "daily||Mon..Fri 08:00||*:0/15||03:00||25:00||x||''||*-*-1||Mon 3:00 Europe/Stockholm||03:00 Foo/Bar||%i||hourly daily".split("||")
SAME = {"unit_description": "unit_string_printf", "unit_mounts_for": "unit_requires_mounts_for", "bool!": "bool", "tristate": "bool", "unit_path_printf!": "unit_path_printf",
        "sec_fix_0": "sec", "sec_def_infinity": "sec", "nsec": "sec", "job_timeout_sec": "sec", "job_running_timeout_sec": "sec", "service_timeout": "sec",
        "service_timeout_abort": "sec", "obsolete_unit_deps": "unit_deps", "allowed_cpuset": "unit_cpu_set", "namespace_flags": "restrict_namespaces", "string": "unit_string_printf"}


def tables(path):
    text = open(path, encoding="utf-8").read()
    kinds = re.search(r"KINDS = '([^']*)'", text).group(1).split()
    out = {}
    for section in ("Unit", "Install", "Service", "Socket", "Timer", "Path"):
        body = re.search(r"^  " + section + r": \[\n(.*?)\n  \]\.join", text, re.S | re.M).group(1)
        for item in " ".join(re.findall(r"'([^']*)'", body)).split():
            key, readers, *_ = item.split(":")
            out.setdefault(section, []).append((key, [(kinds[int(part.split(".")[0])], int(part.split(".")[1])) for part in readers.split("+")]))
    return out


def values(kind, key):
    if kind == "timer":
        return CALENDARS if key == "OnCalendar" else POOL["sec"].split("||")
    kind = SAME.get(kind, kind)
    if key == "ListenSequentialPacket":  # without IPv6 in the kernel the tool answers differently here
        return [value for value in POOL[kind].split("||") if not value.startswith("[")]
    return ["" if value == "''" else value for value in POOL[kind].split("||")] if kind in POOL else ["yes", "x", ""]


SKELETON = {
    "service": "[Service]\nExecStart=/bin/true\n", "socket": "[Socket]\nListenStream=/run/t.sock\n", "timer": "[Timer]\nOnBootSec=5\n", "path": "[Path]\nPathExists=/x\n",
}
OWN = {"Service": "service", "Socket": "socket", "Timer": "timer", "Path": "path"}


def ask(program, folder, name, text):
    """Line numbers with a remark, and whether the unit was refused."""
    for old in os.listdir(folder):
        os.unlink(os.path.join(folder, old))
    for file, body in {"b.service": "[Service]\nExecStart=/bin/true\n", "t.service": "[Service]\nExecStart=/bin/true\n", name: text}.items():
        with open(os.path.join(folder, file), "w", encoding="utf-8", newline="") as stream:
            stream.write(body)
    env = {"SYSTEMD_UNIT_PATH": folder, "SYSTEMD_COLORS": "0", "LANG": "C.UTF-8", "PATH": "/usr/bin:/bin", "SYSTEMD_LOG_LEVEL": "info", "SYSTEMD_LOG_TARGET": "console", "HOME": "/root", "USER": "root"}
    done = subprocess.run([program, "verify", "--man=no", os.path.join(folder, name)], env=env, capture_output=True, text=True, timeout=30)
    lines = [int(found) for found in re.findall("^" + re.escape(os.path.join(folder, name)) + r":(\d+): ", done.stderr, re.M)]
    return lines, "configuration has fatal error" in done.stderr or f"Unit {name} failed to load properly" in done.stderr


def judge(program, folder, kind, items):
    """One digit per item. After a line that is refused the program reads no further, so the rest is asked again."""
    out = []
    while items:
        text, places = SKELETON[kind], []
        for section, key, value in items:
            text += f"[{section}]\n{key}={value}\n"
            places.append(text.count("\n"))
        lines, refused = ask(program, folder, f"t.{kind}", text)
        last = max(lines) if lines and refused and max(lines) in places else None
        for index, place in enumerate(places):
            out.append(2 if place == last else 1 if place in lines else 0)
            if place == last:
                break
        items = items[index + 1:]
    return out


def main():
    out, table, *programs = sys.argv[1:]
    programs = [item.split("=", 1) for item in programs]
    wanted = {}
    for section, items in tables(table).items():
        for key, readers in items:
            for kind, _ in readers:
                for value in values(kind, key):
                    alone = kind in ("trigger_unit", "emergency_action")
                    wanted.setdefault((OWN.get(section, "service"), (section, key, value) if alone else ""), {})[(section, key, value)] = None
    answers = {}
    with tempfile.TemporaryDirectory() as folder:
        for (kind, _), items in wanted.items():
            items = list(items)
            for start in range(0, len(items), 12):
                part = items[start:start + 12]
                for digits in zip(part, *(judge(program, folder, kind, part) for _, program in programs)):
                    section, key, value = digits[0]
                    answers.setdefault(f"{section}.{key}", {})[value] = "".join(str(digit) for digit in digits[1:])
    groups = {}
    for name, given in answers.items():
        groups.setdefault(json.dumps(given, ensure_ascii=False, separators=(",", ":")), []).append(name)
    said = {name: subprocess.run([program, "--version"], capture_output=True, text=True).stdout.split("\n")[0] for name, program in programs}
    with open(out, "w", encoding="utf-8") as stream:
        stream.write('{"tool": "systemd-analyze verify --man=no",\n "versions": ' + json.dumps(said) + ',\n "groups": [\n')
        stream.write(",\n".join('{"settings": "' + " ".join(names) + '", "answers": ' + given + "}" for given, names in groups.items()) + "\n]}\n")
    print(len(answers), "settings,", sum(len(given) for given in answers.values()), "values,", len(groups), "groups,", os.path.getsize(out), "bytes")


main()
