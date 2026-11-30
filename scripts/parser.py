import re
from html.parser import HTMLParser
class Inputs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values={}
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag=="input" and a.get("id"):
            self.values[a["id"]]=a.get("value","")
def parse_deck(html, code):
    p=Inputs(); p.feed(html)
    if p.values.get("copyDeckID") != code:
        raise ValueError("deck code mismatch")
    names=dict(re.findall(r"PCGDECK\.searchItemNameAlt\[(\d+)\]='([^']*)'",html))
    full=dict(re.findall(r"PCGDECK\.searchItemName\[(\d+)\]='([^']*)'",html))
    images=dict(re.findall(r"PCGDECK\.searchItemCardPict\[(\d+)\]='([^']*)'",html))
    cards=[]
    for k in ("pke","gds","tool","tech","sup","sta","ene","ajs"):
        value=p.values["deck_"+k]
        for item in filter(None,value.split("-")):
            cid,n,_=item.split("_")
            n=int(n)
            if n<=0 or not names[cid] or not images[cid].startswith("/assets/images/card_images/"):
                raise ValueError("invalid card")
            cards.append(dict(card_id=cid,count=n,name_jp=names[cid],full_name=full[cid],category=k,image_url="https://www.pokemon-card.com"+images[cid]))
    if sum(c["count"] for c in cards)!=60:
        raise ValueError("not 60 cards")
    return cards
