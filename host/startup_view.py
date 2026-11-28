"""Offline, accessible before/after viewer for the startup-order check."""
from html import escape


def render(r):
    def panel(checks,passed,title):
        verdict="Pass" if passed else "Hold"
        rows=[]
        for c in checks:
            launch=f"Line {c['launch']}" if c["launch"] else "Absent"
            wait=f"Line {c['line']} · {c['command']}" if c["line"] else "Absent"
            timeout=(f"{escape(c['timeout'])} s" if c["timeout"] else "—")
            rows.append(f"<tr><th>{escape(c['device'])}</th><td>{launch}<small>{escape(c['provider'])}</small></td>"
                        f"<td>{wait}</td><td>{timeout}</td><td>{escape(c['state'])}</td></tr>")
        return f"""<section><p class="eyebrow">{title}</p><h1>Startup order <mark class="{verdict}">{verdict}</mark></h1>
<div class="scroll"><table><thead><tr><th>Required device</th><th>Provider launch</th><th>Readiness check</th><th>Timeout setting</th><th>Finding</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div></section>"""
    preview=r["preview"]
    extra=""
    if preview:
        extra=f"""<details class="preview"><summary>Inspect proposed repair</summary>
<p>Move the adjacent wait below its provider. BootLedger rechecked the edited text in memory.</p><pre>{escape(preview["diff"])}</pre>
{panel(preview["checks"],preview["passed"],"Repair preview")}</details>"""
    return f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BootLedger · {escape(r['file'])}</title><style>
*{{box-sizing:border-box}}body{{margin:0;background:#f3f4ec;color:#173c32;font:16px/1.5 system-ui,sans-serif}}header{{background:#103d32;color:white;padding:18px 6%;font-size:25px;font-weight:720}}main{{max-width:1150px;margin:auto;padding:32px 20px}}h1{{font-size:clamp(36px,5vw,60px);letter-spacing:-.065em;line-height:1.1;margin:10px 0 26px}}mark{{border-radius:4px;padding:0 8px}}.Hold{{background:#ffdbc4;color:#863e23}}.Pass{{background:#c0e9d4;color:#075139}}.eyebrow,small,code,pre{{font:14px/1.5 ui-monospace,monospace}}small{{display:block}}table{{border-collapse:collapse;width:100%;background:#fffef8;text-align:left}}td,th{{padding:13px 10px;border-bottom:1px solid #ccd6cb}}.scroll{{overflow:auto}}summary{{cursor:pointer;font-weight:650}}details{{margin:20px 0;padding:16px;border:1px solid #b7c8bd}}.preview{{background:#fffef8}}pre{{overflow:auto;background:#163a30;color:#eff4ea;padding:18px}}code{{overflow-wrap:anywhere}}p{{max-width:75ch}}</style>
<header>BootLedger</header><main>{panel(r['checks'],r['passed'],escape(r['file']))}{extra}
<p>Each row checks whether a declared driver appears before its device readiness check in this script. The timeout is a configuration value. Device availability and boot latency require a target run.</p>
<details><summary>Review evidence</summary><p>Buildfile SHA-256<br><code>{escape(r['source_sha256'])}</code></p><p>Provider contract SHA-256<br><code>{escape(r['contract_sha256'])}</code></p></details></main></html>"""
