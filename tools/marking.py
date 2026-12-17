"""Build the game's original condensed marking face (fontTools and shapely)."""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

# Single-line templates on a ten-unit cap height. Rounded corners are clipped
# to reproduce the facets of a die-cut instrument marking.
O = "1.5,0 4.5,0 6,1.4 6,8.6 4.5,10 1.5,10 0,8.6 0,1.4 1.5,0"
P = "0,10.8 0,0 4.6,0 6,1.4 6,4.1 4.6,5.5 0,5.5"
C = "6,3 6,1.5 4.5,0 1.5,0 0,1.5 0,8.5 1.5,10 4.5,10 6,8.5 6,7"
I = "0,-.8 0,10.8"
H = I+"|0,5 6,5|6,-.8 6,10.8"
G = {
"АA":"0,10.7 2.7,0 3.3,0 6,10.7|1,7 5,7",
"Б":"6,0 0,0 0,10 4.6,10 6,8.6 6,5.8 4.6,4.4 0,4.4",
"ВB":"0,0 4.5,0 5.8,1.3 5.8,3.7 4.5,5 0,5 4.6,5 6,6.4 6,8.6 4.6,10 0,10 0,0",
"Г":"0,10.8 0,0 5.7,0",
"Д":"0,10 1.6,7 2,0 7,0 7,10|0,12.6 0,10 8,10 8,12.6",
"ЕE":"6,0 0,0 0,10 6,10|0,5 5,5",
"Ж": "4.7,-.8 4.7,10.8|0,-.5 3,5 6.4,5 9.4,-.5|0,10.5 3,5|6.4,5 9.4,10.5",
"З3":"0,2.4 0,1.4 1.4,0 4.6,0 6,1.4 6,3.6 4.6,5 2,5 4.6,5 6,6.4 6,8.6 4.6,10 1.4,10 0,8.6 0,7.6",
"И":"0,-.8 0,10 6,0 6,10.8",
"КK":"0,-.8 0,10.8|6,-.4 0,6.4|2.4,3.7 6.3,10.45",
"Л":"-.7,10.4 .3,9 1.3,0 6,0 6,10.8",
"МM":"0,10.8 0,0 3.9,7 7.8,0 7.8,10.8",
"НH":H, "ОO0":O, "П":"0,10.8 0,0 6,0 6,10.8","РP":P,"СC":C,
"ТT":"-.5,0 6.5,0|3,0 3,10.8","У":"0,-.45 3.7,7|6.6,-.5 2.8,9 1.6,10 -.1,10",
"Ф":"4,-.85 4,10.9|1.5,1.5 6.5,1.5 8,3 8,7 6.5,8.5 1.5,8.5 0,7 0,3 1.5,1.5",
"ХX":"0,-.45 6.3,10.45|6.3,-.45 0,10.45",
"Ц":"0,-.8 0,10 7.3,10 7.3,12.6|6,-.8 6,10",
"Ч":"0,-.8 0,4.2 1.4,5.6 6,5.6|6,-.8 6,10.8",
"Ш":"0,-.8 0,10 8.6,10 8.6,-.8|4.3,-.8 4.3,10",
"Ь": "0,-.8 0,10 4.6,10 6,8.6 6,5.8 4.6,4.4 0,4.4",
"Э":"0,3 0,1.4 1.4,0 4.6,0 6,1.4 6,8.6 4.6,10 1.4,10 0,8.6 0,7|2,5 6,5",
"Ю":I+"|0,5 3.1,5|4.5,0 7.5,0 9,1.5 9,8.5 7.5,10 4.5,10 3,8.5 3,1.5 4.5,0",
"Я":"6,10.8 6,0 1.4,0 0,1.4 0,4 1.4,5.4 6,5.4|3.2,5.4 -.15,10.4",
"1":".5,2.4 3.5,0 3.5,10|.6,10 6,10",
"2":"0,3 0,1.4 1.4,0 4.6,0 6,1.4 6,3.8 0,8.6 0,10 6.6,10",
"4":"4.6,-.5 0,6 0,7 7.2,7|5.6,3.5 5.6,10.8",
"5":"6,0 .3,0 0,4.7 1.5,4.1 4.6,4.1 6,5.5 6,8.6 4.6,10 1.4,10 0,8.6 0,7.8",
"6":"5.8,2 5.8,1.35 4.4,0 1.5,0 0,1.5 0,8.6 1.4,10 4.6,10 6,8.6 6,5.9 4.6,4.5 1.4,4.5 0,5.9",
"7":"-.6,0 6,0 6,1.4 1.3,10.5",
"8":O+"|0,4 1.3,5 4.7,5 6,4|0,6 1.3,5|4.7,5 6,6",
"9":"0,8 0,8.6 1.4,10 4.5,10 6,8.5 6,1.4 4.6,0 1.4,0 0,1.4 0,4.1 1.4,5.5 4.6,5.5 6,4.1",
"D":"0,0 4,0 6,2 6,8 4,10 0,10 0,0","F":"0,10.8 0,0 6,0|0,5 5,5",
"G":C+"|6,7 6,5.6 3.2,5.6","I":I,"J":"0,7 0,8.5 1.5,10 4.5,10 6,8.5 6,-.8",
"L":"0,-.8 0,10 6,10","N":"0,10.8 0,0 6,10 6,-.8","Q":O+"|3.5,7.5 6.8,11",
"R":P+"|3,5.5 6,10.45","S":"6,2.8 6,1.4 4.6,0 1.4,0 0,1.4 0,3.6 6,6.4 6,8.6 4.6,10 1.4,10 0,8.6 0,7.2",
"U":"0,-.8 0,8.5 1.5,10 4.5,10 6,8.5 6,-.8","V":"0,-.5 3,10 6,-.5",
"W":"0,-.6 2,10 4.6,3 7.2,10 9.2,-.6","Y":"0,-.4 3,5 6,-.4|3,5 3,10.8","Z":"0,0 6,0 6,1 0,9 0,10 6,10",
"-":"0,5 4.3,5","/":"0,11 4,-1",":":"0,2 0,4|0,8 0,10",".":"0,9 0,10.8",
}
G.update({"Ё":G["ЕE"]+"|1,-3.6 1,-2|4.7,-3.6 4.7,-2","Й":G["И"]+"|1,-3.6 2,-2.5 4,-2.5 5,-3.6",
"Ы":G["Ь"]+"|9,-.8 9,10.8","Ъ":G["Ь"]+"|-3,0 0,0","Щ":G["Ш"]+"|8.6,10 9.8,10 9.8,12.6"})
fb=FontBuilder(1000,isTTF=True)
glyphs={".notdef":TTGlyphPen(None).glyph(), "space":TTGlyphPen(None).glyph()}
metrics={k:(315,0) for k in glyphs}
mapping={32:"space"}
for chars,strokes in G.items():
    geom=unary_union([LineString([tuple(map(float,p.split(','))) for p in stroke.split()]).buffer(.85, cap_style=2, join_style=2,mitre_limit=1.35) for stroke in strokes.split('|')]).intersection(box(-10,-5,15,12.6 if chars in ["Ц","Щ","Д"] else 10.8))
    x0,_,x1,_=geom.bounds
    width=round((x1-x0)*54)
    advance=519 if chars[-1].isdigit() else width+105
    pad=(advance-width)//2
    pen=TTGlyphPen(None)
    for poly in getattr(geom,'geoms',[geom]):
        if poly.area<.01:continue
        poly=orient(poly,sign=1)
        for ring in [poly.exterior,*poly.interiors]:
            pts=[(round((x-x0)*54+pad),round((10.8-y)*60)) for x,y in list(ring.coords)[:-1]]
            pen.moveTo(pts[0])
            for pt in pts[1:]:pen.lineTo(pt)
            pen.closePath()
    name='uni%04X'%ord(chars[0])
    glyphs[name]=pen.glyph()
    metrics[name]=(advance,pad)
    for c in chars:mapping[ord(c)]=name
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap(mapping)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=900,descent=-170)
fb.setupNameTable({'familyName':'Kombinat 09','styleName':'Regular','psName':'Kombinat09-Regular','fullName':'Kombinat 09 Regular'})
fb.setupOS2(sTypoAscender=900,sTypoDescender=-170,usWinAscent=900,usWinDescent=170,sCapHeight=696)
fb.setupPost()
fb.font.flavor='woff'
fb.save(Path(__file__).resolve().parents[1]/'css'/'kombinat.woff')

