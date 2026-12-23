"""Two tiny clients for the PostgreSQL and MySQL protocols over a Unix socket (standard library only).

They exist because the recordings need a statement to be sent without waiting for the answer: only
then can one see that it is blocked. Test use only: no encryption, no passwords.
"""
import select
import socket
import struct


class DbError(Exception):
    def __init__(self, code, message):
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message


class Base:
    def __init__(self, path):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.connect(path)
        self.buf = b""

    def _recv(self, n):
        while len(self.buf) < n:
            part = self.sock.recv(65536)
            if not part:
                raise ConnectionError("server closed the connection")
            self.buf += part
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def ready(self, timeout=0.0):
        """True when an answer has begun to arrive."""
        return bool(self.buf) or bool(select.select([self.sock], [], [], timeout)[0])

    def query(self, sql):
        """Runs one statement and returns (rows, tag); raises DbError."""
        self.send(sql)
        return self.result()

    def rows(self, sql):
        return self.query(sql)[0]

    def one(self, sql):
        return self.query(sql)[0][0][0]

    def close(self):
        self.sock.close()


class Pg(Base):
    def __init__(self, path, user="postgres", database="postgres"):
        super().__init__(path)
        body = struct.pack("!I", 196608) + b"".join(x.encode() + b"\0" for x in ("user", user, "database", database)) + b"\0"
        self.sock.sendall(struct.pack("!I", len(body) + 4) + body)
        self.pid = None
        self.notices = []
        self._until_ready()

    def _message(self):
        head = self._recv(5)
        return head[:1], self._recv(struct.unpack("!I", head[1:])[0] - 4)

    @staticmethod
    def _fields(body):
        return {p[:1].decode(): p[1:].decode() for p in body.split(b"\0") if p}

    def _until_ready(self):
        rows, tag, error = [], "", None
        while True:
            kind, body = self._message()
            if kind == b"K":
                self.pid = struct.unpack("!I", body[:4])[0]
            elif kind == b"D":
                count, at, row = struct.unpack("!H", body[:2])[0], 2, []
                for _ in range(count):
                    size = struct.unpack("!i", body[at:at + 4])[0]
                    at += 4
                    row.append(None if size < 0 else body[at:at + size].decode())
                    at += max(size, 0)
                rows.append(row)
            elif kind == b"C":
                tag = body[:-1].decode()
            elif kind == b"N":
                self.notices.append(self._fields(body))
            elif kind == b"E":
                f = self._fields(body)
                error = DbError(f["C"], f["M"])
                if f["S"] == "FATAL":  # the server closes the connection now
                    raise error
            elif kind == b"Z":
                if error:
                    raise error
                return rows, tag

    def send(self, sql):
        body = sql.encode() + b"\0"
        self.sock.sendall(b"Q" + struct.pack("!I", len(body) + 4) + body)

    def result(self):
        return self._until_ready()


class My(Base):
    def __init__(self, path, user="root", database=None):
        super().__init__(path)
        _, hello = self._packet()
        version = hello[1:hello.index(b"\0", 1)]
        self.version = version.decode()
        at = 1 + len(version) + 1
        self.id = struct.unpack("<I", hello[at:at + 4])[0]
        # 0x2: an update reports the rows it found, as PostgreSQL does, not only those it changed.
        flags = 0x1 | 0x2 | 0x200 | 0x2000 | 0x8000 | 0x80000 | (0x8 if database else 0)
        body = struct.pack("<IIB23x", flags, 1 << 24, 45) + user.encode() + b"\0" + b"\0"
        if database:
            body += database.encode() + b"\0"
        body += b"caching_sha2_password\0"
        self._write(body, 1)
        seq, answer = self._packet()
        while answer[0] not in (0x00, 0xFF):
            if answer[0] == 0xFE:  # another method: an empty password is an empty answer
                self._write(b"", seq + 1)
            seq, answer = self._packet()
        self._check(answer)

    def _packet(self):
        head = self._recv(4)
        return head[3], self._recv(head[0] | head[1] << 8 | head[2] << 16)

    def _write(self, body, seq):
        self.sock.sendall(struct.pack("<I", len(body))[:3] + bytes([seq & 255]) + body)

    @staticmethod
    def _check(body):
        if body[0] == 0xFF:
            raise DbError(struct.unpack("<H", body[1:3])[0], body[9:].decode())

    @staticmethod
    def _int(body, at):
        first = body[at]
        if first < 0xFB:
            return first, at + 1
        if first == 0xFB:
            return None, at + 1
        size = {0xFC: 2, 0xFD: 3, 0xFE: 8}[first]
        return int.from_bytes(body[at + 1:at + 1 + size], "little"), at + 1 + size

    def send(self, sql):
        self._write(b"\x03" + sql.encode(), 0)

    def result(self):
        _, body = self._packet()
        self._check(body)
        if body[0] == 0x00:
            affected, at = self._int(body, 1)
            _, at = self._int(body, at)
            info = body[at + 4:]
            return [], f"OK {affected} {info.decode(errors='replace').strip()}".strip()
        columns, _ = self._int(body, 0)
        for _ in range(columns + 1):  # the column descriptions and the end mark
            self._packet()
        rows = []
        while True:
            _, body = self._packet()
            self._check(body)
            if body[0] == 0xFE and len(body) < 9:
                return rows, f"SELECT {len(rows)}"
            at, row = 0, []
            for _ in range(columns):
                size, at = self._int(body, at)
                if size is None:
                    row.append(None)
                else:
                    row.append(body[at:at + size].decode())
                    at += size
            rows.append(row)
