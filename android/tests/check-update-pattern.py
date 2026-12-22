"""Run python3 android/tests/check-update-pattern.py on Linux with libicu installed.

Android uses ICU for java.util.regex. OpenJDK accepts a stray closing brace that
ICU rejects when the app starts its update check. Pass "-" to test Java source
from stdin, for example from git show.
"""

import ctypes as c
import ctypes.util
import json
from pathlib import Path
import re
import sys


source = Path(__file__).resolve().parents[1] / "app/src/main/java/kr/worldtable/games/AppRelease.java"
java = sys.stdin.read() if sys.argv[1:] == ["-"] else source.read_text(encoding="utf-8")
compiled = re.findall(r'\bPattern\.compile\(\s*("(?:[^"\\]|\\.)*")\s*\)', java)
versions = [literal for literal in compiled if "versionCode" in literal]
if len(versions) != 1:
    sys.exit("Expected a single versionCode pattern literal in AppRelease")
# This ASCII Java literal uses the same quote and backslash escapes as JSON.
pattern = json.loads(versions[0]).encode("ascii")

library = ctypes.util.find_library("icui18n")
if not library:
    sys.exit("Install the ICU runtime library (libicui18n) to run this check")
icu = c.CDLL(library)
version = re.search(r"\.so\.(\d+)", library)
suffix = "_" + version[1] if version else ""


def function(name, result, *args):
    fn = getattr(icu, name + suffix)
    fn.restype, fn.argtypes = result, args
    return fn


ptr, integer = c.c_void_p, c.c_int32
error_name = function("u_errorName", c.c_char_p, integer)
compile_regex = function("uregex_openC", ptr, c.c_char_p, c.c_uint32, ptr, ptr)
set_text = function("uregex_setText", None, ptr, ptr, integer, ptr)
matches = function("uregex_matches", c.c_int8, ptr, integer, ptr)
close = function("uregex_close", None, ptr)

status = integer(0)
regex = compile_regex(pattern, 0, None, c.byref(status))
if not regex or status.value > 0:
    sys.exit(f"AppRelease pattern rejected by {library}: {error_name(status.value).decode()}")
try:
    for body, expected in [(b'{"versionCode":12345}\n', True), (b'{"versionCode":12345', False)]:
        text = (c.c_uint16 * len(body))(*body)  # ICU takes UTF-16 code units.
        set_text(regex, text, len(body), c.byref(status))
        if bool(matches(regex, 0, c.byref(status))) != expected or status.value > 0:
            sys.exit(f"Unexpected result for {body!r}: {error_name(status.value).decode()}")
finally:
    close(regex)
print(f"AppRelease pattern compiled and matched the expected inputs with {library}")
