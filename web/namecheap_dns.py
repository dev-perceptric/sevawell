#!/usr/bin/env python3
"""Points names at a server through the Namecheap API, keeping every other record.

    python3 namecheap_dns.py example.com www.example.com app.example.com 203.0.113.5

Namecheap has no "add a record" call: each save replaces the whole list, and it
drops MX records unless the mail setting is sent along. So this reads the list,
saves a copy, shows the change, asks, writes everything back, then reads it
again to prove that nothing else changed. Standard library only.
"""

import argparse
import getpass
import ipaddress
import json
import os
import re
import secrets
import socket
import struct
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

API = "https://api.namecheap.com/xml.response"
MAIL_MODES = {"MX": {"MX"}, "MXE": {"MX", "MXE"}}


class Stop(Exception):
    pass


class Namecheap:
    def __init__(self, user: str, key: str, client_ip: str, domain: str, url: str = API) -> None:
        sld, tld = domain.split(".")
        self.url, self.key = url, key
        self.common = {"ApiUser": user, "UserName": user, "ApiKey": key, "ClientIp": client_ip, "SLD": sld, "TLD": tld}

    def call(self, command: str, result: str, **params: str) -> ET.Element:
        body = urllib.parse.urlencode({**self.common, **params, "Command": f"namecheap.domains.dns.{command}"})
        request = urllib.request.Request(self.url, body.encode(), {"User-Agent": "dns-script/1"})
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                root = ET.fromstring(response.read())
        except (OSError, ET.ParseError) as error:
            raise Stop(f"Namecheap could not be reached or gave an unreadable answer ({type(error).__name__}).") from None
        for element in root.iter():
            element.tag = element.tag.rpartition("}")[2]
        if root.get("Status") != "OK":
            errors = "; ".join(f"{e.text} ({e.get('Number')})" for e in root.iter("Error")) or "no reason given"
            raise Stop(f"Namecheap refused: {errors.replace(self.key, '***')}")
        found = root.find(f".//{result}")
        if found is None:
            raise Stop("Namecheap's answer was missing the expected part.")
        return found

    def read(self) -> dict:
        found = self.call("getHosts", "DomainDNSGetHostsResult")
        if found.get("IsUsingOurDNS", "").lower() != "true":
            raise Stop("This domain's DNS is not managed at Namecheap, so add the record where it is managed.")
        return {"mail": found.get("EmailType", ""), "records": [dict(h.attrib) for h in found if h.tag.lower() == "host"]}

    def nameservers(self) -> list:
        return [n.text.strip() for n in self.call("getList", "DomainDNSGetListResult").iter("Nameserver") if n.text]

    def write(self, records: list, mail: str) -> None:
        params = {"EmailType": mail} if mail else {}
        for i, r in enumerate(records, 1):
            params.update({f"HostName{i}": r["Name"], f"RecordType{i}": r["Type"],
                           f"Address{i}": r["Address"], f"TTL{i}": r.get("TTL") or "1799"})
            if r["Type"] == "MX":
                params[f"MXPref{i}"] = r["MXPref"]
        if self.call("setHosts", "DomainDNSSetHostsResult", **params).get("IsSuccess", "").lower() != "true":
            raise Stop("Namecheap did not accept the change. Nothing was changed.")


def identity(r: dict) -> tuple:
    address = r["Address"][:-1] if r["Address"].endswith(".") else r["Address"]
    return (r["Name"].lower() or "@", r["Type"], address, r.get("TTL") or "1799", r.get("MXPref") if r["Type"] == "MX" else "")


def show(r: dict) -> str:
    address = r["Address"] if len(r["Address"]) < 60 else r["Address"][:57] + "..."
    return f"{r['Name']:<22} {r['Type']:<7} {address}"


def plan(zone: dict, hosts: list, ip: str) -> tuple:
    """Returns (records kept, records replaced, records added)."""
    for r in zone["records"]:
        # These cannot be written back as they are, so a save would change them.
        if r.get("IsActive", "true").lower() != "true":
            raise Stop(f"One record is switched off, and saving would switch it on: {show(r)}")
        if r.get("IsDDNSEnabled", "false").lower() == "true":
            raise Stop(f"One record uses Dynamic DNS, and saving could turn that off: {show(r)}")
        if zone["mail"] not in MAIL_MODES.get(r["Type"], {zone["mail"]}):
            raise Stop(f"The mail setting ({zone['mail']}) does not match this record: {show(r)}")
    replaced, added = [], []
    for host in hosts:
        clash = [r for r in zone["records"] if (r["Name"].lower() or "@") == host
                 and r["Type"] in {"A", "AAAA", "ALIAS", "CNAME", "URL", "URL301", "FRAME"}]
        if [(r["Type"], r["Address"]) for r in clash] != [("A", ip)]:
            replaced += clash
            added.append({"Name": host, "Type": "A", "Address": ip, "TTL": "1799"})
    return [r for r in zone["records"] if r not in replaced], replaced, added


def lookup(name: str, server: str) -> list:
    """Asks one nameserver directly, so no old answer is in the way."""
    number = secrets.randbits(16)
    question = b"".join(bytes([len(p)]) + p.encode() for p in name.split(".")) + b"\0" + struct.pack(">HH", 1, 1)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.settimeout(4)
        sock.sendto(struct.pack(">HHHHHH", number, 0, 1, 0, 0, 0) + question, (server, 53))
        data = sock.recv(2048)
    if struct.unpack(">H", data[:2])[0] != number:
        return []
    at, found = 12 + len(question), []
    for _ in range(struct.unpack(">H", data[6:8])[0]):
        while data[at] and data[at] < 192:
            at += data[at] + 1
        at += 2 if data[at] >= 192 else 1
        kind, _, _, size = struct.unpack(">HHIH", data[at:at + 10])
        at += 10
        if kind == 1:
            found.append(socket.inet_ntoa(data[at:at + 4]))
        at += size
    return found


def wait_until_live(name: str, ip: str, servers: list, seconds: int = 900) -> None:
    print(f"Waiting for {name} to appear. This is often a minute or two.", flush=True)
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        try:
            if servers and all(lookup(name, s) == [ip] for s in servers):
                print(f"{name} now points to {ip}.")
                return
        except (OSError, IndexError, struct.error):
            pass
        time.sleep(10)
    raise Stop("The record is saved, but Namecheap is not serving it yet. Wait a while, then run this again.")


def ask(question: str) -> str:
    with open("/dev/tty", "r+b", buffering=0) as tty:
        tty.write(question.encode())
        return tty.readline().decode().strip()


def run(api: Namecheap, names: list, ip: str, confirm, wait=wait_until_live) -> None:
    domain = ".".join(names[0].split(".")[-2:])
    zone = api.read()
    kept, replaced, added = plan(zone, [name[:-len(domain) - 1] or "@" for name in names], ip)
    records = kept + added
    if not added:
        print("Every record is already there.")
    else:
        # Readable only by the person running this.
        fd, path = tempfile.mkstemp(".json", f"{domain}-dns-{time.strftime('%Y%m%d')}-", ".")
        with os.fdopen(fd, "w") as copy:
            json.dump(zone, copy, indent=2)
        print(f"\nA copy of the current records is in {os.path.abspath(path)}\n")
        for r in kept:
            print("  keep   ", show(r))
        for r in replaced:
            print("  REMOVE ", show(r))
        for r in added:
            print("  ADD    ", show(r))
        print()
        if confirm("Save this at Namecheap? Type yes: ").lower() not in ("yes", "y"):
            raise Stop("Nothing was changed.")
        if api.read() != zone:
            raise Stop("The records changed while you were deciding. Nothing was saved. Run this again.")
        api.write(records, zone["mail"])
        after = api.read()
        have, want = [sorted(map(identity, x)) for x in (after["records"], records)]
        if have != want or after["mail"] != zone["mail"]:
            lost = [r for r in records if identity(r) not in have]
            raise Stop("Saved, but the list came back different. Check it at Namecheap now, using the copy above.\n"
                       + "\n".join(f"  missing {show(r)}" for r in lost))
        print("Saved. Every other record is unchanged.")
    servers = api.nameservers()
    for name in names:
        wait(name, ip, servers)


def main() -> None:
    parser = argparse.ArgumentParser(description="Point names at a server, keeping every other DNS record.")
    parser.add_argument("names", nargs="+", metavar="name")
    parser.add_argument("ip")
    parser.add_argument("--client-ip", help="the address this computer has on the internet, if it is not IP")
    args = parser.parse_args()
    names = list(dict.fromkeys(name.lower().rstrip(".") for name in args.names))
    domains = {".".join(name.split(".")[-2:]) for name in names}
    try:
        for name in names:
            if not re.fullmatch(r"([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}", name) or len(name.split(".")[-2]) < 4:
                raise Stop("Use a name such as app.example.com. Two-part endings such as .co.uk are not supported.")
        if len(domains) > 1:
            raise Stop("Use names from one domain at a time.")
        try:
            ip = str(ipaddress.IPv4Address(args.ip))
        except ValueError:
            raise Stop("The second part must be an IPv4 address.") from None
        user = os.environ.get("NAMECHEAP_API_USER") or ask("Namecheap username: ")
        key = os.environ.get("NAMECHEAP_API_KEY") or getpass.getpass("Namecheap API key (hidden): ").strip()
        run(Namecheap(user, key, args.client_ip or ip, domains.pop()), names, ip, ask)
    except Stop as reason:
        text = str(reason)
        if "refused" in text and re.search(r"\bip\b|1011150", text, re.I):
            text += (f"\nAllow this address first: Namecheap > Profile > Tools > API Access > Whitelisted IPs, add "
                     f"{args.client_ip or args.ip}. Then run this again.")
        sys.exit(f"STOPPED: {text}")
    except KeyboardInterrupt:
        sys.exit("\nSTOPPED. If it had not said \"Saved\", nothing was changed.")


if __name__ == "__main__":
    main()
