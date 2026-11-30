import datetime as dt
import json, re, time, urllib.request, urllib.parse
from parser import parse_deck
BASE="https://players.pokemon-card.com/"
def get(url):
    time.sleep(0.8)
    req=urllib.request.Request(url,headers={"User-Agent":"PTCG deck analysis test/0.0.1","Accept":"*/*"})
    with urllib.request.urlopen(req,timeout=25) as r:
        return r.read(5000000).decode("utf-8")
def api(path,params):
    v=json.loads(get(BASE+path+"?"+urllib.parse.urlencode(params)))
    if v.get("code")!=200: raise ValueError("API non-200")
    return v
def main():
    cutoff=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()-dt.timedelta(days=6)
    events=[]; seen=set(); offset=0
    for page in range(20):
        v=api("event_search",[("offset",offset),("order",4),("result_resist",1),("event_type[]","3:1"),("event_type[]","3:2")])
        rows=v["event"]
        if not rows: break
        for e in rows:
            eid=e["event_holding_id"]
            if eid not in seen and dt.datetime.strptime(e["event_date_params"],"%Y%m%d").date()>=cutoff:
                seen.add(eid);events.append(e)
        offset+=len(rows)
        if offset>=v["eventCount"] or all(dt.datetime.strptime(e["event_date_params"],"%Y%m%d").date()<cutoff for e in rows): break
    else: raise RuntimeError("event page safety cap reached")
    print("Recent events:",len(events),flush=True)
    # If no recent events, exercise a known sample without treating it as recent.
    ids=[e["event_holding_id"] for e in events] or [1115633]
    if len(ids)>100: raise RuntimeError("event safety cap reached")
    decks={};results=[];errors=[]
    for eid in ids:
        offset=0; total=None; players=set()
        while total is None or offset<total:
            if offset>=4096: raise RuntimeError("result safety cap reached")
            v=api("event_result_detail_search",{"event_holding_id":eid,"offset":offset,"per_page":64})
            total=v["count"]; rows=v["results"]
            if not rows and offset<total: raise RuntimeError("incomplete pagination")
            for row in rows:
                pid=row["player_id"]
                if pid in players: raise RuntimeError("duplicate result")
                players.add(pid)
                code=row.get("deck_id")
                results.append(dict(event_id=eid,result_no=len(players),rank=row["rank"],points=row["point"],deck_code=code))
                if not code or code in decks: continue
                if not re.fullmatch(r"[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}",code): errors.append("invalid deck code");continue
                if len(decks)>=500: raise RuntimeError("deck safety cap reached")
                try:
                    cards=parse_deck(get("https://www.pokemon-card.com/deck/confirm.html/deckID/"+code),code)
                    decks[code]=cards
                except Exception as exc: errors.append(type(exc).__name__+": "+str(exc)[:200])
            offset+=len(rows)
        print("Event",eid,"results",offset,flush=True)
    report=dict(recent_events=len(events),sample_fallback=not bool(events),results=len(results),decks=len(decks),errors=errors,bytes=len(json.dumps(decks,ensure_ascii=False).encode()))
    print(json.dumps(report,ensure_ascii=False),flush=True)
    if errors or not decks: raise RuntimeError("deck validation incomplete")
if __name__=="__main__": main()
