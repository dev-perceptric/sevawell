import contextlib
import io
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs
from xml.sax.saxutils import quoteattr

from web.namecheap_dns import Namecheap, Stop, run

IP = "203.0.113.5"


def record(name, kind, address, pref="10", ttl="1799", **more):
    return {"Name": name, "Type": kind, "Address": address, "MXPref": pref, "TTL": ttl,
            "IsActive": "true", "IsDDNSEnabled": "false", **more}


class FakeNamecheap:
    """Behaves as the real one does: a save replaces everything and can drop mail."""

    def __init__(self) -> None:
        self.mail, self.ours, self.error, self.writes, self.lose = "MX", "true", "", 0, False
        self.records = [
            record("@", "MX", "mail.example.net.", "50"),
            record("@", "TXT", 'v=spf1 include:_spf.example.net ~all & "q" <x>+é'),
            record("@", "URL", "http://www.example.com/?a=1&b=2", ttl="300"),
            record("key1._domainkey", "CNAME", "key1.example.net."),
        ]

    def answer(self, form: dict) -> str:
        if self.error:
            return f'<ApiResponse Status="ERROR"><Errors><Error Number="1011150">{self.error}</Error></Errors></ApiResponse>'
        command = form["Command"].rsplit(".", 1)[1]
        if command == "getList":
            inner = "<DomainDNSGetListResult><Nameserver>ns1.example.net</Nameserver></DomainDNSGetListResult>"
        elif command == "getHosts":
            rows = "".join("<host " + " ".join(f"{k}={quoteattr(v)}" for k, v in r.items()) + " />" for r in self.records)
            inner = f'<DomainDNSGetHostsResult EmailType="{self.mail}" IsUsingOurDNS="{self.ours}">{rows}</DomainDNSGetHostsResult>'
        else:
            self.writes += 1
            self.mail = form.get("EmailType", self.mail)
            self.records, i = [], 1
            while f"HostName{i}" in form:
                r = record(form[f"HostName{i}"], form[f"RecordType{i}"], form[f"Address{i}"],
                           form.get(f"MXPref{i}", "10"), form[f"TTL{i}"])
                if r["Type"] != "MX" or self.mail == "MX":
                    self.records.append(r)
                i += 1
            if self.lose:
                self.records.pop(0)
            inner = '<DomainDNSSetHostsResult IsSuccess="true" />'
        return ('<?xml version="1.0"?><ApiResponse Status="OK" xmlns="http://api.namecheap.com/xml.response">'
                f"<Errors /><CommandResponse>{inner}</CommandResponse></ApiResponse>")


class DnsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.fake = fake = FakeNamecheap()

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                form = parse_qs(self.rfile.read(int(self.headers["content-length"])).decode(), keep_blank_values=True)
                body = fake.answer({k: v[0] for k, v in form.items()}).encode()
                self.send_response(200)
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *_):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(folder.name)
        self.api = Namecheap("me", "topsecret", IP, "example.com", f"http://127.0.0.1:{server.server_port}")

    def go(self, answer="yes", names=("app.example.com",)) -> str:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            run(self.api, list(names), IP, answer if callable(answer) else lambda _: answer, wait=lambda *_: None)
        return out.getvalue()

    def test_adds_the_record_and_keeps_the_rest_exactly(self) -> None:
        before = list(self.fake.records)
        self.go()
        self.assertEqual(self.fake.records, before + [record("app", "A", IP)])
        self.assertEqual(self.fake.mail, "MX")
        self.assertEqual(len(os.listdir(".")), 1)
        self.go()
        self.assertEqual(self.fake.writes, 1)

    def test_replaces_only_what_stands_in_the_way(self) -> None:
        self.fake.records += [record("app", "CNAME", "old.example.net."), record("app", "TXT", "keep")]
        self.assertIn("REMOVE  app", self.go())
        self.assertEqual([(r["Type"], r["Address"]) for r in self.fake.records if r["Name"] == "app"],
                         [("TXT", "keep"), ("A", IP)])

    def test_moves_the_bare_domain_and_www_but_not_mail(self) -> None:
        self.fake.records += [record("www", "CNAME", "parking.example.net."), record("app", "A", IP)]
        names = ("example.com", "www.example.com", "app.example.com")
        self.go(names=names)
        self.assertEqual([(r["Name"], r["Type"]) for r in self.fake.records],
                         [("@", "MX"), ("@", "TXT"), ("key1._domainkey", "CNAME"), ("app", "A"), ("@", "A"), ("www", "A")])
        self.assertIn("already there", self.go(names=names))
        self.assertEqual(self.fake.writes, 1)

    def test_stops_without_writing(self) -> None:
        def change_meanwhile(_):
            self.fake.records.append(record("new", "A", IP))
            return "yes"

        cases = [
            ("no", lambda: None), (change_meanwhile, lambda: None),
            ("yes", lambda: setattr(self.fake, "ours", "false")),
            ("yes", lambda: setattr(self.fake, "mail", "FWD")),
            ("yes", lambda: self.fake.records.append(record("x", "A", IP, IsActive="false"))),
            ("yes", lambda: self.fake.records.append(record("x", "A", IP, IsDDNSEnabled="true"))),
        ]
        for answer, prepare in cases:
            self.fake.__init__()
            prepare()
            with self.assertRaises(Stop):
                self.go(answer)
            self.assertEqual(self.fake.writes, 0)

    def test_says_so_if_a_record_is_lost(self) -> None:
        self.fake.lose = True
        with self.assertRaisesRegex(Stop, "missing @ +MX +mail.example.net"):
            self.go()

    def test_errors_never_show_the_key(self) -> None:
        self.fake.error = "Invalid request IP for topsecret"
        with self.assertRaisesRegex(Stop, r"Invalid request IP for \*\*\*"):
            self.go()


if __name__ == "__main__":
    unittest.main()
