import re, json, sys
def literals(src):
    """yield (kind, content_parts) for JS string literals; template parts as list of str/('expr')"""
    i, n = 0, len(src); out = []
    def read_template(i):
        parts=[]; buf=''
        while i < n:
            c = src[i]
            if c == '\\': buf += src[i:i+2]; i += 2; continue
            if c == '`': parts.append(buf); return parts, i+1
            if c == '$' and i+1<n and src[i+1]=='{':
                parts.append(buf); buf=''; i += 2; depth=1; start=i
                while i<n and depth:
                    ch=src[i]
                    if ch=='`':
                        sub, i = read_template(i+1); out.append(('t', sub)); continue
                    if ch in '\'"':
                        j=i+1
                        while j<n and src[j]!=ch:
                            if src[j]=='\\': j+=1
                            j+=1
                        out.append(('s',[src[i+1:j]])); i=j+1; continue
                    if ch=='{': depth+=1
                    elif ch=='}': depth-=1
                    i+=1
                parts.append(None); continue
            buf += c; i += 1
        parts.append(buf); return parts, i
    while i < n:
        c = src[i]
        if c == '/' and i+1<n and src[i+1]=='/':
            j = src.find('\n', i); i = n if j<0 else j; continue
        if c == '/' and i+1<n and src[i+1]=='*':
            j = src.find('*/', i+2); i = n if j<0 else j+2; continue
        if c == '/' :
            # regex literal heuristic: previous non-space char is one of ( , = : [ ! & | ? { } ; or return
            k=i-1
            while k>=0 and src[k] in ' \t': k-=1
            if k<0 or src[k] in '(,=:[!&|?{};\n' or src[max(0,k-5):k+1].endswith('return'):
                j=i+1; cls=False
                while j<n:
                    if src[j]=='\\': j+=2; continue
                    if src[j]=='[': cls=True
                    elif src[j]==']': cls=False
                    elif src[j]=='/' and not cls: break
                    elif src[j]=='\n': break
                    j+=1
                i=j+1; continue
        if c in '\'"':
            j=i+1
            while j<n and src[j]!=c:
                if src[j]=='\\': j+=1
                if src[j]=='\n': break
                j+=1
            out.append(('s',[src[i+1:j]])); i=j+1; continue
        if c == '`':
            parts, i = read_template(i+1); out.append(('t', parts)); continue
        i += 1
    return out
TAG = re.compile(r'<[^<>]*>')
ATTR = re.compile(r'\b(?:title|placeholder|aria-label)\s*=\s*"([^"]*)"')
def norm(s): return re.sub(r'\s+', ' ', s).strip()
SPANISH = re.compile(r'[A-Za-zÁÉÍÓÚÑáéíóúñ¿¡]')
def interesting(s):
    if not SPANISH.search(s): return False
    t = s.replace('{}','')
    if re.fullmatch(r'[\w.#\-\[\]=:>*/\\ ,()"\'@$%^+|?!]*', t) and ' ' not in t.strip(): return False  # identifiers / selectors
    if re.search(r'=>|\bfunction\b|\.innerHTML|document\.|\bconst\b|\blet\b|;\s*$', t): return False
    if re.fullmatch(r'[a-z0-9_\-]+', t.strip()): return False   # css classes, keys
    if re.match(r'^[\w-]+:\s*[\w#.%-]+;?', t) and ':' in t and ';' in t: return False  # css
    if re.fullmatch(r'[\w.\-]+\.(xml|json|pbo|c|cpp|txt|bin|bisign|bikey|biprivatekey|exe|log|rpt|adm)', t.strip(), re.I): return False
    return True
def segments_from_parts(parts):
    # join with placeholders, then split on tags
    s=''; 
    for p in parts: s += '\u0000' if p is None else p
    res=[]
    for m in ATTR.finditer(s): res.append(m.group(1))
    for seg in TAG.split(s): res.append(seg)
    return res
def run(files):
    found = {}
    for f in files:
        src = open(f, encoding='utf8').read()
        if f.endswith('.html'):
            for m in ATTR.finditer(src): found.setdefault(norm(m.group(1)), f)
            body = re.sub(r'<(script|style)[\s\S]*?</\1>', '', src)
            for seg in TAG.split(body):
                t = norm(seg)
                if interesting(t): found.setdefault(t, f)
            continue
        for kind, parts in literals(src):
            for seg in segments_from_parts(parts):
                t = norm(seg.replace('\\n',' ').replace('\\"','"').replace("\\'","'"))
                # placeholders \0 → {}
                t = re.sub(r'\s*\u0000\s*', lambda m: (' ' if m.group(0).startswith(' ') else '') + '{}' + (' ' if m.group(0).endswith(' ') else ''), t).strip()
                if not t or t == '{}': continue
                if interesting(t): found.setdefault(t, f)
    return found
if __name__ == '__main__':
    found = run(sys.argv[2:])
    json.dump(found, open(sys.argv[1],'w'), ensure_ascii=False, indent=0)
    print(len(found))
