/*
 * BufferMaker — fiches de paillasse : tampons, rôles, incompatibilités, gestes, quiz.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE). DONNÉES pures.
 * pKa et coefficients : Sigma-Aldrich Buffer Reference Center, tables Good. Valeurs pratiques à 25 °C.
 */
(function (root) {
  'use strict';
  const BUFFERS = [
    { n: 'Citrate', sys: 'citrate', pka: 4.39, pk: '3,13 · 4,76 · 6,40', lo: 3.0, hi: 6.2, d: 0, plus: 'Couvre une large plage grâce à ses trois pKa.', moins: 'Capte Ca²⁺ et Mg²⁺ ; nourrit les moisissures.' },
    { n: 'Formiate', pka: 3.75, lo: 2.8, hi: 4.8, d: 0, plus: 'Volatil : idéal en spectrométrie de masse.', moins: 'Corrosif, odeur forte.' },
    { n: 'Acétate', sys: 'acetate', pka: 4.76, lo: 3.8, hi: 5.8, d: 0, plus: 'Insensible à la température, bon marché.', moins: 'Volatil : le pH dérive flacon ouvert.' },
    { n: 'MES', sys: 'mes', pka: 6.15, lo: 5.5, hi: 6.7, d: -0.011, plus: 'Se lie très peu aux métaux, transparent aux UV.', moins: 'Ne supporte pas bien l’autoclave.' },
    { n: 'Bis-Tris', sys: 'bistris', pka: 6.50, lo: 5.8, hi: 7.2, d: -0.012, plus: 'Remplace le cacodylate, bon pour les gels neutres.', moins: 'Forme des complexes avec plusieurs métaux.' },
    { n: 'PIPES', pka: 6.76, lo: 6.1, hi: 7.5, d: -0.0085, plus: 'Très stable en température, cytosquelette et microscopie.', moins: 'La forme acide ne se dissout qu’avec de la soude.' },
    { n: 'Phosphate', sys: 'phosphate', pka: 6.86, lo: 5.8, hi: 8.0, d: -0.0028, plus: 'Physiologique, transparent, presque insensible à la température.', moins: 'Précipite avec Ca²⁺ et Mg²⁺ ; inhibe kinases et phosphatases ; pH abaissé à la congélation (sel de sodium).' },
    { n: 'Imidazole', pka: 7.0, lo: 6.2, hi: 7.8, d: -0.014, plus: 'Élution des étiquettes histidine.', moins: 'Se lie aux métaux, absorbe à 280 nm, toxique pour la reproduction.' },
    { n: 'MOPS', sys: 'mops', pka: 7.20, lo: 6.5, hi: 7.9, d: -0.015, plus: 'Gels d’ARN, milieux bactériens.', moins: 'Jaunit à la lumière et à la chaleur.' },
    { n: 'HEPES', sys: 'hepes', pka: 7.55, lo: 6.8, hi: 8.2, d: -0.014, plus: 'Proche du pH physiologique, peu toxique pour les cellules.', moins: 'Produit H₂O₂ à la lumière ; gêne le dosage de Lowry.' },
    { n: 'Tris', sys: 'tris', pka: 8.06, lo: 7.0, hi: 9.0, d: -0.028, plus: 'Économique, compatible avec la plupart des enzymes.', moins: 'Très sensible à la température ; amine réactive (NHS, aldéhydes, DEPC) ; faible sous pH 7,5.' },
    { n: 'Borate', sys: 'borate', pka: 9.24, lo: 8.3, hi: 10.2, d: -0.018, plus: 'Antimicrobien, bon pour les couplages.', moins: 'Se complexe aux sucres et au glycérol.' },
    { n: 'CHES', pka: 9.45, lo: 8.6, hi: 10.0, d: -0.009, plus: 'Études d’enzymes à pH basique.', moins: 'Peut inhiber certaines déshydrogénases.' },
    { n: 'Carbonate', sys: 'carbonate', pka: 10.0, lo: 9.2, hi: 10.8, d: -0.009, plus: 'Coating ELISA.', moins: 'Absorbe le CO₂ de l’air ; précipite le calcium.' }
  ];

  const ROLES = {
    nacl: 'Force ionique : garde les protéines solubles et limite les interactions non spécifiques.', kcl: 'Potassium physiologique, complète la force ionique.',
    nah2po4: 'Forme acide du phosphate : tient le pH.', na2hpo4: 'Forme basique du phosphate : tient le pH.', kh2po4: 'Forme acide du phosphate : tient le pH.', k2hpo4: 'Forme basique du phosphate : tient le pH.',
    tris: 'Tampon : tient le pH entre 7 et 9.', trishcl: 'Forme acide du Tris.', hepes: 'Tampon : tient le pH autour de 7,5.', mes: 'Tampon : tient le pH autour de 6.', mops: 'Tampon : tient le pH autour de 7,2.', pipes: 'Tampon autour de pH 6,8.', bistris: 'Tampon : tient le pH autour de 6,5.', ches: 'Tampon autour de pH 9,4.', boric: 'Tampon basique, conducteur modéré.', nahco3: 'Forme acide du couple carbonate.', na2co3: 'Forme basique du couple carbonate.',
    acoh: 'Acide faible : tampon ou fixateur des protéines dans le gel.', naoac: 'Base conjuguée de l’acide acétique ; neutralise les charges de l’ADN.', koac: 'Le potassium précipite le SDS et les protéines avec lui.', citric: 'Acide du couple citrate.', na3cit: 'Base du couple citrate ; capte le calcium.', hcooh: 'Acide du couple formiate.', hcoona: 'Base du couple formiate.',
    edta: 'Piège Mg²⁺ et Ca²⁺ : bloque nucléases et métalloprotéases.', egta: 'Piège surtout le calcium.', nan3: 'Empêche bactéries et moisissures de pousser.',
    sds: 'Détergent dénaturant : déplie les protéines et leur donne une charge négative.', triton: 'Détergent doux : ouvre les membranes sans dénaturer.', tween20: 'Détergent très doux : évite que les protéines collent.', doc: 'Détergent ionique : solubilise les protéines de membrane.',
    glycine: 'Ion mobile lent : resserre les bandes dans le gel de concentration.', imidazole: 'Mime l’histidine : entre en compétition pour le nickel.', gsh: 'Entre en compétition avec la GST pour la résine.', dtt: 'Casse les ponts disulfure.', tcep: 'Réducteur stable, sans odeur.', bme: 'Casse les ponts disulfure, volatil.', urea: 'Déplie les protéines.',
    glycerol: 'Alourdit l’échantillon et protège du gel.', meoh: 'Fixe les protéines ; retire le SDS et aide la membrane à les retenir.', etoh: 'Solvant.', d2o: 'Signal de lock du spectromètre.', dss: 'Référence à 0 ppm.', tsp: 'Référence de déplacement en RMN.', maleic: 'Étalon de quantification.',
    coomassie: 'Colorant des protéines.', ponceau: 'Colorant réversible des protéines.', bpb: 'Front de migration visible.', bsa: 'Occupe les sites collants, stabilise les protéines diluées.', tryptone: 'Peptides : source d’azote et d’acides aminés.', yeast: 'Vitamines, bases et oligoéléments.', agar: 'Gélifie sous 40 °C environ.', glucose: 'Source de carbone et d’énergie.',
    nh4cl: 'Source d’azote ; fait gonfler puis éclater les hématies.', khco3: 'Maintient le pH pendant la lyse.', mgcl2: 'Cofacteur enzymatique, stabilise les ribosomes et l’ADN.', mgso4: 'Magnésium et soufre.', cacl2: 'Calcium.', nh42so4: 'Précipite les protéines par relargage.', naoh: 'Base forte : monte le pH, dénature l’ADN.', hcl: 'Acide fort : descend le pH.', amp: 'Sélectionne les bactéries résistantes.', kan: 'Sélectionne les bactéries résistantes.', cam: 'Sélectionne les bactéries résistantes.'
  };

  // Incompatibilités : a et b = familles ; lvl 3 danger, 2 ne marche pas, 1 à surveiller.
  const PH = ['nah2po4', 'na2hpo4', 'kh2po4', 'k2hpo4'], K = ['kcl', 'kh2po4', 'k2hpo4', 'koac', 'khco3'], DIV = ['cacl2', 'mgcl2', 'mgso4'], ACID = ['hcl', 'acoh', 'hcooh', 'citric'];
  const CLASH = [
    { a: ['nan3'], b: ACID, lvl: 3, t: 'Azoture + acide', d: 'Libère HN₃, un gaz très toxique. Travailler au-dessus de pH 7.' },
    { a: ['sds'], b: K, lvl: 2, t: 'SDS + potassium', d: 'Le dodécylsulfate de potassium précipite en paillettes blanches. Passer aux sels de sodium.' },
    { a: PH, b: DIV, lvl: 2, t: 'Phosphate + calcium ou magnésium', d: 'Précipité blanc. Changer pour HEPES ou Tris, ou ajouter les cations en dernier et très dilués.' },
    { a: ['nahco3', 'na2co3', 'khco3'], b: DIV, lvl: 2, t: 'Carbonate + calcium ou magnésium', d: 'Précipité de carbonate.' },
    { a: ['edta', 'egta'], b: DIV, lvl: 1, t: 'EDTA + magnésium ou calcium', d: 'L’EDTA capte les cations 1 pour 1 : l’enzyme n’en a plus. Compter l’excès libre.' },
    { a: ['tcep'], b: PH, lvl: 1, t: 'TCEP + phosphate', d: 'Le TCEP se dégrade vite au pH neutre en phosphate. Préparer juste avant usage.' },
    { a: ['urea'], b: ['tris', 'glycine'], lvl: 1, t: 'Urée + amines', d: 'Le cyanate issu de l’urée modifie les amines. Urée fraîche, jamais au-dessus de 37 °C.' },
    { a: ['boric'], b: ['glycerol', 'glucose'], lvl: 1, t: 'Borate + sucres', d: 'Le borate se complexe aux diols : le pH baisse.' },
    { a: ['glucose'], b: ['tryptone', 'yeast', 'glycine'], lvl: 1, t: 'Glucose + acides aminés à l’autoclave', d: 'Réaction de Maillard : le milieu brunit. Ajouter le glucose stérile après.' }
  ];
  const WARN = [ // sans second produit « en base » : mémo
    { t: 'Eau de Javel + acide', lvl: 3, d: 'Dégage du chlore. Ne jamais désinfecter à la Javel un tampon acide.' }, { t: 'Eau de Javel + ammoniaque ou guanidine', lvl: 3, d: 'Gaz toxiques. Attention aux kits d’extraction, riches en guanidine.' },
    { t: 'DTT ou EDTA + colonne nickel', lvl: 2, d: 'Le DTT réduit le nickel (résine brune), l’EDTA l’arrache (résine blanche).' }, { t: 'Azoture + HRP', lvl: 2, d: 'L’azoture inhibe la peroxydase : pas de révélation.' }, { t: 'Tris + formaldéhyde ou ester NHS', lvl: 2, d: 'L’amine du Tris consomme le réactif. Passer au PBS ou à l’HEPES.' }, { t: 'Phosphate + phosphatase alcaline', lvl: 2, d: 'Le phosphate inhibe l’enzyme. Passer au TBS.' }
  ];
  function conflicts(fams, ph) {
    const out = CLASH.filter(c => fams.some(f => c.a.includes(f)) && fams.some(f => c.b.includes(f)));
    if (fams.includes('nan3') && ph != null && ph < 6.2 && !out.some(c => c.lvl === 3)) out.unshift({ lvl: 3, t: 'Azoture sous pH 6,2', d: 'Une partie passe en HN₃, un gaz très toxique.' });
    return out;
  }

  const ACIDS = [['HCl', 37, 1.19, 36.46], ['H₂SO₄', 96, 1.84, 98.08], ['HNO₃', 65, 1.39, 63.01], ['H₃PO₄', 85, 1.70, 98.00], ['Acide acétique', 99.7, 1.05, 60.05], ['Acide formique', 98, 1.22, 46.03], ['Ammoniaque', 28, 0.90, 17.03], ['NaOH', 50, 1.53, 40.00]].map(([n, pct, d, mw]) => ({ n, pct, M: pct * 10 * d / mw }));
  const FICHES = [
    { id: 'regler', t: 'Régler un pH sans le rater', s: 'pH', h: [['Calibrer', 'Deux solutions étalons qui encadrent votre pH : 4 et 7, ou 7 et 10. Rincer et tamponner la sonde, sans frotter.'], ['Attendre la température', 'La dissolution du Tris refroidit, l’acide réchauffe. Régler à la température d’usage.'], ['Approcher lentement', 'Acide ou base concentrés au début, puis 1 M, puis 0,1 M pour les derniers 0,3.'], ['Dépassé ?', 'Ne pas faire d’allers-retours : chaque correction ajoute du sel. Au-delà de deux, recommencer.'], ['Garder du volume', 'Régler à 80 ou 90 % du volume, puis compléter.']] },
    { id: 'choisir', t: 'Choisir un tampon', s: 'pH', h: [['La règle du pKa', 'Un tampon travaille bien à ± 1 unité de son pKa. À l’écart d’une unité, il ne reste qu’un tiers de son pouvoir.'], ['Penser à la direction', 'Si la réaction libère de l’acide, prendre un pKa un peu sous le pH visé.'], ['Regarder les métaux', 'Enzyme à Mg²⁺ ou Ca²⁺ : éviter phosphate, citrate et carbonate.'], ['Regarder la chimie', 'Couplage sur amine : ni Tris ni glycine. Fixation aux aldéhydes : pareil.'], ['Regarder la mesure', 'Sous 230 nm, préférer le phosphate : les autres absorbent.']] },
    { id: 'temp', t: 'La température déplace le pH', s: 'pH', w: 'temp', h: [['Le cas du Tris', 'Il perd environ 0,028 unité par degré gagné. Réglé à pH 8,0 à 25 °C, il est à 8,6 en chambre froide et à 7,7 à 37 °C.'], ['Les indifférents', 'Phosphate, acétate et citrate bougent à peine.'], ['Congélation', 'Le phosphate de sodium cristallise en gelant et le pH peut chuter de plusieurs unités : préférer le potassium ou un tampon de Good.']] },
    { id: 'd2o', t: 'pH dans le D₂O', s: 'pH', h: [['La correction', 'La sonde sous-estime dans le D₂O pur : pD = valeur lue + 0,4.'], ['À 10 % de D₂O', 'L’effet est négligeable : on lit et on note le pH tel quel.'], ['Bien noter', 'Écrire « pH* » pour une valeur lue sans correction.']] },
    { id: 'dilution', t: 'Pourquoi le pH change en diluant', s: 'pH', h: [['Force ionique', 'Le pKa dépend du sel présent. Un PBS 10X lu à 6,8 donne bien 7,4 une fois dilué.'], ['La bonne méthode', 'Diluer une petite prise à 1X et mesurer celle-là.'], ['Tampon trop dilué', 'Sous 5 mM, le CO₂ de l’air suffit à faire bouger le pH.']] },
    { id: 'ordre', t: 'L’ordre des gestes', s: 'Gestes', h: [['1. L’eau d’abord', '80 % du volume final dans le bécher.'], ['2. Les poudres une à une', 'Attendre que la solution soit limpide avant la suivante.'], ['3. Le pH', 'Avant les détergents, qui encrassent la sonde.'], ['4. Détergents et glycérol', 'En dernier, en agitant doucement pour ne pas mousser.'], ['5. Compléter', 'Dans une fiole jaugée ou une éprouvette, jamais au trait d’un bécher (± 5 %).'], ['6. Étiqueter', 'Nom, concentration, pH, date, initiales, pictogrammes.']] },
    { id: 'steril', t: 'Autoclave ou filtre ?', s: 'Gestes', h: [['Autoclave', 'Sels, Tris, EDTA, PBS sans calcium, milieux, agar, glycérol.'], ['Filtre 0,22 µm', 'Glucose, antibiotiques, HEPES, MES, MOPS, imidazole, vitamines, protéines.'], ['Ni l’un ni l’autre', 'SDS : il mousse et précipite, et rien n’y pousse. DTT et β-mercaptoéthanol : préparer et congeler.'], ['Piège', 'Phosphate et magnésium ensemble précipitent à l’autoclave : les stériliser à part.']] },
    { id: 'acides', t: 'Acides et bases concentrés', s: 'Gestes', w: 'acids', h: [['Toujours l’acide dans l’eau', 'L’inverse projette. Hotte, lunettes, gants, blouse fermée.'], ['Verser, attendre, verser', 'Bain de glace pour l’acide sulfurique et la soude.']] },
    { id: 'reducteurs', t: 'DTT, TCEP ou β-ME ?', s: 'Biochimie', h: [['DTT', '1 à 10 mM. Efficace au-dessus de pH 7, mais s’oxyde en une journée. Incompatible avec le nickel.'], ['TCEP', '0,5 à 1 mM. Travaille à tout pH, stable, compatible avec le nickel. Neutraliser la solution mère, très acide.'], ['β-mercaptoéthanol', '5 à 20 mM. Volatil et odorant : hotte, et renouveler chaque jour.']] },
    { id: 'detergents', t: 'Doser un détergent', s: 'Biochimie', w: 'cmc', h: [['La CMC', 'Sous cette concentration, pas de micelles : les membranes restent fermées. Travailler à 2 à 10 fois la CMC.'], ['Dialyse', 'Une CMC haute se dialyse bien (CHAPS, octylglucoside), une CMC basse presque pas (Triton, Tween).']] }
  ];
  const CMC = [['SDS', '7 à 10 mM', '0,23 %'], ['Désoxycholate', '2 à 6 mM', '0,24 %'], ['CHAPS', '8 à 10 mM', '0,5 %'], ['Octylglucoside', '20 à 25 mM', '0,7 %'], ['DDM', '0,17 mM', '0,009 %'], ['Triton X-100', '0,2 à 0,3 mM', '0,02 %'], ['Tween-20', '0,06 mM', '0,007 %']];

  const QUIZ = [
    { q: 'Votre Tris est réglé à pH 8,0 à 25 °C. Quel est son pH en chambre froide ?', a: ['Environ 7,4', 'Toujours 8,0', 'Environ 8,6'], ok: 2, why: 'Le pKa du Tris monte de 0,028 par degré perdu : 21 degrés de moins, 0,6 unité de plus.' },
    { q: 'Vous versez du SDS dans du PBS froid et tout devient blanc. Pourquoi ?', a: ['Le potassium précipite le SDS', 'Le phosphate se décompose', 'Le NaCl est saturé'], ok: 0, why: 'Le dodécylsulfate de potassium est très peu soluble. Le PBS contient du KCl.' },
    { q: 'Quel tampon pour coupler un ester NHS à une protéine ?', a: ['Tris pH 8', 'HEPES pH 8', 'Glycine pH 8'], ok: 1, why: 'Tris et glycine portent une amine primaire qui consomme le réactif.' },
    { q: 'À une unité du pKa, quelle part du pouvoir tampon reste-t-il ?', a: ['Un tiers', 'La moitié', '90 %'], ok: 0, why: '4 × 10 ÷ 11² = 33 % du maximum.' },
    { q: 'L’EDTA refuse de se dissoudre. Que faire ?', a: ['Chauffer à 95 °C', 'Ajouter de la soude jusqu’à pH 8', 'Ajouter de l’acide'], ok: 1, why: 'Le sel disodique ne passe en solution qu’une fois déprotoné, vers pH 8.' },
    { q: 'Dans quel ordre diluer l’acide sulfurique ?', a: ['L’eau dans l’acide', 'L’acide dans l’eau', 'Peu importe'], ok: 1, why: 'L’inverse fait bouillir l’eau en surface et projette de l’acide.' },
    { q: 'Quel mélange dégage un gaz très toxique ?', a: ['Azoture + acide', 'Tris + NaCl', 'EDTA + soude'], ok: 0, why: 'L’azoture devient HN₃, volatil et très toxique.' },
    { q: 'Votre résine de nickel est devenue brune. Coupable ?', a: ['L’imidazole', 'Le DTT', 'Le NaCl'], ok: 1, why: 'Le DTT réduit le nickel. Prendre du TCEP ou un peu de β-mercaptoéthanol.' },
    { q: 'La sonde affiche 7,0 dans du D₂O pur. Quel est le pD ?', a: ['6,6', '7,0', '7,4'], ok: 2, why: 'pD = valeur lue + 0,4.' },
    { q: 'Quel tampon éviter avec une enzyme qui a besoin de calcium ?', a: ['HEPES', 'Phosphate', 'MOPS'], ok: 1, why: 'Le phosphate de calcium précipite.' },
    { q: 'Quand ajouter le Tween-20 ?', a: ['Avant le pH', 'Après le pH', 'Avant l’eau'], ok: 1, why: 'Les détergents encrassent la sonde et faussent la lecture.' },
    { q: 'Que mesure un trait de bécher ?', a: ['Le volume à 0,1 % près', 'Le volume à 5 % près', 'La masse'], ok: 1, why: 'Pour un volume juste : fiole jaugée ou éprouvette.' }
  ];
  const api = { BUFFERS, ROLES, CLASH, WARN, conflicts, ACIDS, FICHES, CMC, QUIZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BMKnow = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
