"""FASE 10 — gera module/data/catalog/spell-buffs.json a partir de uma tabela
levantada no compêndio PF2e 8.6.1 (spells-srd × spell-effects, Player Core 1 e 2).
Critério: a magia tem um 'Spell Effect' oficial e beneficia aliados (ou é aura
no conjurador). Uso: python3 build_buffs_magias.py"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'module', 'data', 'catalog', 'spell-buffs.json')
SE = 'Compendium.pf2e.spell-effects.Item.'
# slug, label, effect id, rangeType, feet, maxTargets ('all' p/ área), allowSelf, willing, fonte, duração, cooldown
T = [
 ('guidance','Guidance','3qHKBDF7lrHw8jFK','ranged',30,1,True,False,'PC1 cantrip 1','until the start of your next turn','guidance-immunity'),
 ('courageous-anthem','Courageous Anthem','beReeFroAx24hj83','emanation',60,'all',True,False,'PC1 composition cantrip 1','1 round',None),
 ('song-of-strength','Song of Strength','8adLKKzJy49USYJt','emanation',60,'all',True,False,'PC1 composition cantrip 1','1 round',None),
 ('rallying-anthem','Rallying Anthem','DLwTvjjnqs2sNGuG','emanation',60,'all',True,False,'PC1 composition cantrip 2','1 round',None),
 ('triple-time','Triple Time','HtaDbgTIzdiTiKLX','emanation',60,'all',True,False,'PC1 composition cantrip 2','1 round',None),
 ('uplifting-overture','Uplifting Overture','ITErgFRfydm1xmnW','ranged',60,1,False,False,'PC1 composition cantrip 1','1 round',None),
 ('stoke-the-heart','Stoke the Heart','TpVkVALUBrBQjULn','ranged',30,1,True,False,'PC1 cantrip 1','1 minute (sustained)',None),
 ('bless','Bless','Gqy7K6FnbLtwGpud','self',None,1,True,False,'PC1 rank 1','1 minute — aura no conjurador',None),
 ('bit-of-luck','Bit of Luck','C9IBDViaUxVq0Jzn','ranged',30,1,True,True,'PC1 focus 1','1 minute','bit-of-luck-immunity'),
 ('ant-haul','Ant Haul','5yCL7InrJDHpaQjz','touch',None,1,True,False,'PC1 rank 1','8 hours',None),
 ('infuse-vitality','Infuse Vitality','X7RD0JRxhJV9u2LC','ranged',30,3,True,True,'PC1 rank 1','1 minute (1 a 3 alvos conforme as ações)',None),
 ('protection','Protection','RawLEPwyT5CtCZ4D','touch',None,1,True,True,'PC1 rank 1','1 minute',None),
 ('runic-body','Runic Body','MqZ6FScbfGtXB8tt','touch',None,1,True,True,'PC1 rank 1','1 minute',None),
 ('illusory-disguise','Illusory Disguise','3Ktyd5F9lOPo4myk','ranged',30,1,True,True,'PC1 rank 1','1 hour',None),
 ('healers-blessing',"Healer's Blessing",'IjoYgBgEYSTZKmab','ranged',30,1,True,True,'PC1 focus 1','1 minute',None),
 ('hymn-of-healing','Hymn of Healing','C1GAlZ6Gmmw0QIJN','ranged',30,1,True,False,'PC1 focus 1','4 rounds (sustained)',None),
 ('life-boost','Life Boost','NQZ88IoKeMBsfjp7','ranged',30,1,True,False,'PC1 focus 1','4 rounds',None),
 ('soothing-words','Soothing Words','an4yZ6dyIDOFa1wa','ranged',30,1,False,False,'PC1 focus 1','1 minute',None),
 ('blood-ward','Blood Ward','aDOL3OAEWf3ka9oT','ranged',30,1,True,False,'PC1 focus 1','1 minute (sustained)',None),
 ('magics-vessel',"Magic's Vessel",'zpxIwEjnLUSO1B4z','touch',None,1,True,False,'PC1 focus 1','1 minute (sustained)',None),
 ('protective-wards','Protective Wards','dWbg2gACxMkSnZag','emanation',5,'all',True,False,'PC1 focus 1','1 minute (sustained)',None),
 ('incendiary-aura','Incendiary Aura','pE2TWhG97XbhgAdH','self',None,1,True,False,'PC2 focus 1','1 minute — aura no conjurador',None),
 ('enlarge','Enlarge','sPCWrhUHqlbGhYSD','ranged',30,1,True,True,'PC1 rank 2','5 minutes',None),
 ('shrink','Shrink','LXf1Cqi1zyo4DaLv','ranged',30,1,True,True,'PC1 rank 2','5 minutes',None),
 ('gecko-grip','Gecko Grip','qn7uO5Ih01yLJot7','touch',None,1,True,False,'PC1 rank 2','10 minutes',None),
 ('oaken-resilience','Oaken Resilience','HoOujAdQWCN4E6sQ','touch',None,1,True,True,'PC1 rank 2','10 minutes',None),
 ('resist-energy','Resist Energy','con2Hzt47JjpuUej','touch',None,1,True,False,'PC1 rank 2','10 minutes',None),
 ('silence','Silence','mmJNE57hC7G3SPae','touch',None,1,True,True,'PC1 rank 2','1 minute',None),
 ('haste','Haste','ElkXovNrHB0Doi6O','ranged',30,1,True,False,'PC1 rank 3','1 minute',None),
 ('levitate','Levitate','JqrTrvwV7pYStMXz','touch',None,1,True,True,'PC1 rank 3','5 minutes',None),
 ('fly','Fly','MuRBCiZn5IKeaoxi','touch',None,1,True,False,'PC1 rank 4','5 minutes',None),
 ('countless-eyes','Countless Eyes','BfaFe1cI9IkpvmmY','touch',None,1,True,False,'PC2 rank 4','1 minute',None),
 ('mountain-resilience','Mountain Resilience','JHpYudY14g0H4VWU','touch',None,1,True,False,'PC1 rank 4','20 minutes',None),
 ('unfettered-movement','Unfettered Movement','CdAyAiMGESvgNQtz','touch',None,1,True,False,'PC1 rank 4','10 minutes',None),
 ('vapor-form','Vapor Form','sILRkGTwoBywy0BU','touch',None,1,True,True,'PC1 rank 4','5 minutes',None),
 ('moon-frenzy','Moon Frenzy','zRKw95WMezr6TgiT','ranged',30,5,True,True,'PC1 rank 5','1 minute',None),
 ('zealous-conviction','Zealous Conviction','nemThuhp3praALY6','ranged',30,10,True,True,'PC1 rank 6','10 minutes',None),
 ('energy-aegis','Energy Aegis','4Lo2qb5PmavSsLNk','touch',None,1,True,False,'PC1 rank 7','until your next daily preparations',None),
 ('regenerate','Regenerate','dXq7z633ve4E0nlX','touch',None,1,True,True,'PC1 rank 7','1 minute',None),
 ('true-target','True Target','HuvucQ5nfpuVWNrw','ranged',60,4,True,False,'PC1 rank 7','until the start of your next turn',None),
 ('foresight','Foresight','X9Na6IK8FSPcTuoc','touch',None,1,True,False,'PC1 rank 9','1 hour',None),
 ('magic-hide','Magic Hide','qhNUfwpkD8BRw4zj','ranged',30,1,False,False,'PC1 focus 1 (animal companion)','1 minute',None),
 ('enlarge-companion','Enlarge Companion','r3SWKHCXxahSV54y','ranged',30,1,False,False,'PC1 focus 2 (animal companion)','1 minute',None),
 ('diabolic-edict','Diabolic Edict','1kelGCsoXyGRqMd9','ranged',30,1,True,True,'PC2 focus 1','1 round',None),
 ('touch-of-the-moon','Touch of the Moon','3hDKcbhn0j6DsRgm','touch',None,1,True,False,'PC1 focus 4','1 minute',None),
]
# 'If you cast X again, any previous X you cast ... ends' → exclusivo por origem.
EXCLUSIVO = {'bit-of-luck'}
cat = {'_leia-me': "FASE 10 — magias de buff do Player Core 1 e 2 que têm 'Spell Effect' oficial. Gerado por research/ferramentas/build_buffs_magias.py. NENHUMA gera imunidade, exceto Guidance (1 h) e Bit of Luck (24 h), ambas GLOBAIS: o texto não tem possessivo. Bless e Incendiary Aura são AURA no conjurador: o efeito vai só em quem conjura e a aura do sistema distribui. Magias que ganham alvos ao subir de rank (Haste 7º, Fly 7º...) usam o número BASE: escolha menos alvos ou ajuste à mão."}
for slug, label, eid, rt, feet, mx, me, willing, src, dur, cd in T:
    tg = {'rangeType': rt, 'allyOnly': True, 'enemyOnly': False, 'allowSelf': me, 'requiresLineOfEffect': True}
    if feet: tg['rangeFeet'] = feet
    if rt != 'self': tg['maxTargets'] = {'all': True} if mx == 'all' else {'base': mx}
    if willing: tg['requiresWilling'] = True
    cat[slug] = {
        'label': label, 'enabled': True,
        'match': {'system': 'pf2e', 'slugs': [slug], 'itemTypes': ['spell']},
        'requirements': [{'when': f'spell:{slug}', 'label': f'Spell: {label}'}],
        'activity': {'mode': 'encounter', 'durationSeconds': 0, 'pending': False},
        'targeting': tg,
        'resolution': {'via': ['spell', 'item']},
        'effectUuid': SE + eid,
        'cooldowns': [cd] if cd else [],
        **({'effectExclusive': 'per-origin', 'effectPerOrigin': True} if slug in EXCLUSIVO else {}),
        'regra': f'{src}. Duração: {dur}. Efeito oficial do sistema; o rank da conjuração é carimbado no efeito. Conferido no compêndio PF2e 8.6.1.',
    }
json.dump(cat, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(OUT, len(cat) - 1)
