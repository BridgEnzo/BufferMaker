/*
 * BufferMaker — base de données des produits, profils de stabilité et systèmes tampon.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Fichier de DONNÉES pur (aucune dépendance au DOM) : utilisable dans le navigateur
 * (window.BMData) et dans Node (require) pour les tests.
 *
 * Conventions :
 *   mw       masse molaire de la forme pesée (g/mol), hydratation incluse
 *   kind     'solid' (pesée en masse) ou 'liquid' (prélèvement en volume, nécessite density)
 *   density  masse volumique du liquide pur (g/mL), à 20–25 °C
 *   assay    titre massique du liquide commercial (%), ex. HCl 37 % ; défaut 100
 *   family   regroupe les formes d'hydratation d'un même composé
 *   stab     identifiant du profil de stabilité EN SOLUTION AQUEUSE (voir STABILITY)
 *   ghs      pictogrammes SGH principaux (informatif — se référer à la FDS du fournisseur)
 *
 * Les données de stabilité sont des valeurs INDICATIVES et conservatrices, typiques des
 * procédures de laboratoire. Elles ne remplacent ni la FDS / fiche technique du fournisseur
 * ni la SOP de votre laboratoire : elles sont modifiables dans l'application.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Conditions de conservation
  // ---------------------------------------------------------------------------
  const STORAGE = [
    { id: 'rt',  lbl: 'Ambiante (20–25 °C)', short: 'TA' },
    { id: 'c4',  lbl: 'Réfrigéré (2–8 °C)',  short: '4 °C' },
    { id: 'm20', lbl: 'Congelé (−20 °C)',    short: '−20 °C' },
    { id: 'm80', lbl: 'Congelé (−80 °C)',    short: '−80 °C' }
  ];

  // ---------------------------------------------------------------------------
  // Profils de stabilité en solution (durée de vie en jours, par condition).
  // null = conservation déconseillée dans cette condition.
  // ---------------------------------------------------------------------------
  const STABILITY = {
    generic:   { lbl: 'Solution aqueuse (défaut)', rt: 7,   c4: 30,  m20: 180, m80: 365,
                 note: 'Profil par défaut, prudent. Définir une durée spécifique si connue.' },
    phosphate: { lbl: 'Tampon phosphate',          rt: 30,  c4: 90,  m20: 180, m80: 365,
                 note: 'Croissance microbienne possible sans biocide. Les solutions de phosphate de sodium concentrées (≳ 0,5 M) peuvent cristalliser au froid : réchauffer et redissoudre avant usage.' },
    acetate:   { lbl: 'Tampon acétate',            rt: 90,  c4: 180, m20: 365, m80: 365, note: '' },
    formate:   { lbl: 'Tampon formiate',           rt: 90,  c4: 180, m20: 365, m80: 365, note: '' },
    citrate:   { lbl: 'Tampon citrate',            rt: 14,  c4: 60,  m20: 180, m80: 365,
                 note: 'Substrat favorable aux moisissures : filtrer 0,22 µm ou ajouter un biocide.' },
    goods:     { lbl: 'Tampon de Good (MES, HEPES…)', rt: 30, c4: 90, m20: 180, m80: 365,
                 note: "Conserver à l'abri de la lumière (photo-oxydation)." },
    tris:      { lbl: 'Tampon Tris',               rt: 90,  c4: 180, m20: 365, m80: 365,
                 note: 'pH fortement dépendant de la température (≈ −0,028 unité/°C) : ajuster à la température d\'usage.' },
    nmr_ref:   { lbl: 'Référence RMN (DSS, TSP)',  rt: 90,  c4: 180, m20: 365, m80: 365, note: '' },
    azide:     { lbl: 'Azoture de sodium',         rt: 180, c4: 365, m20: 365, m80: 365,
                 note: 'Très toxique. Ne jamais acidifier (dégagement de HN₃). Incompatible avec les canalisations en cuivre/plomb.' },
    d2o:       { lbl: 'D₂O (flacon ouvert)',       rt: 365, c4: 365, m20: null, m80: null,
                 note: 'Hygroscopique : l\'enrichissement isotopique baisse à chaque ouverture. Refermer sous gaz inerte si possible.' },
    salt:      { lbl: 'Sel minéral (NaCl, KCl…)',  rt: 365, c4: 365, m20: 365, m80: 365, note: '' },
    edta:      { lbl: 'EDTA',                      rt: 180, c4: 365, m20: 365, m80: 365, note: '' },
    base:      { lbl: 'Base forte (NaOH)',         rt: 180, c4: 180, m20: null, m80: null,
                 note: 'Absorbe le CO₂ (carbonatation) : flacon plastique bien fermé.' },
    acid:      { lbl: 'Acide minéral dilué',       rt: 365, c4: 365, m20: null, m80: null, note: '' },
    reducing:  { lbl: 'Réducteur (DTT…)',          rt: 1,   c4: 7,   m20: 180, m80: 365,
                 note: 'Préparer extemporanément ou aliquoter et congeler. Oxydation à l\'air.' },
    amino:     { lbl: 'Acide aminé / imidazole',   rt: 90,  c4: 180, m20: 365, m80: 365, note: '' },
    detergent: { lbl: 'Détergent / solution détergente', rt: 90, c4: 180, m20: null, m80: null,
                 note: "Conserver à l'abri de la lumière (Triton, Tween : peroxydes)." },
    media:     { lbl: 'Milieu ou protéine',        rt: 30,  c4: 60,  m20: 180, m80: 365,
                 note: 'Valable stérile. Jeter au moindre trouble.' },
    antibio:   { lbl: 'Antibiotique en solution mère', rt: null, c4: 14, m20: 180, m80: 365,
                 note: 'Aliquoter : pas de recongélation.' },
    recipe:    { lbl: 'Recette (tampon complet)',  rt: 30,  c4: 90,  m20: 180, m80: 365,
                 note: 'Durée du mélange prêt à l’emploi, plafonnée par ses ingrédients.' },
    qnmr:      { lbl: 'Étalon qRMN (acide maléique…)', rt: 30, c4: 90, m20: 365, m80: 365, note: '' }
  };

  // ---------------------------------------------------------------------------
  // Produits
  // ---------------------------------------------------------------------------
  const P = (o) => Object.assign({ kind: 'solid', assay: 100, ghs: '', note: '', stab: 'generic' }, o);

  const PRODUCTS = [
    // --- Phosphates de sodium ---
    P({ id: 'nah2po4_h2o',   family: 'nah2po4', group: 'Tampons', name: 'NaH₂PO₄·H₂O',     formula: 'NaH2PO4·H2O',   cas: '10049-21-5', mw: 137.99, stab: 'phosphate' }),
    P({ id: 'nah2po4_anh',   family: 'nah2po4', group: 'Tampons', name: 'NaH₂PO₄ anhydre', formula: 'NaH2PO4',       cas: '7558-80-7',  mw: 119.98, stab: 'phosphate' }),
    P({ id: 'nah2po4_2h2o',  family: 'nah2po4', group: 'Tampons', name: 'NaH₂PO₄·2H₂O',    formula: 'NaH2PO4·2H2O',  cas: '13472-35-0', mw: 156.01, stab: 'phosphate' }),
    P({ id: 'na2hpo4_anh',   family: 'na2hpo4', group: 'Tampons', name: 'Na₂HPO₄ anhydre', formula: 'Na2HPO4',       cas: '7558-79-4',  mw: 141.96, stab: 'phosphate' }),
    P({ id: 'na2hpo4_2h2o',  family: 'na2hpo4', group: 'Tampons', name: 'Na₂HPO₄·2H₂O',    formula: 'Na2HPO4·2H2O',  cas: '10028-24-7', mw: 177.99, stab: 'phosphate' }),
    P({ id: 'na2hpo4_7h2o',  family: 'na2hpo4', group: 'Tampons', name: 'Na₂HPO₄·7H₂O',    formula: 'Na2HPO4·7H2O',  cas: '7782-85-6',  mw: 268.07, stab: 'phosphate' }),
    P({ id: 'na2hpo4_12h2o', family: 'na2hpo4', group: 'Tampons', name: 'Na₂HPO₄·12H₂O',   formula: 'Na2HPO4·12H2O', cas: '10039-32-4', mw: 358.14, stab: 'phosphate' }),
    // --- Phosphates de potassium ---
    P({ id: 'kh2po4',        family: 'kh2po4',  group: 'Tampons', name: 'KH₂PO₄',         formula: 'KH2PO4',        cas: '7778-77-0',  mw: 136.09, stab: 'phosphate' }),
    P({ id: 'k2hpo4',        family: 'k2hpo4',  group: 'Tampons', name: 'K₂HPO₄ anhydre',  formula: 'K2HPO4',        cas: '7758-11-4',  mw: 174.18, stab: 'phosphate' }),
    // --- Acétate / formiate / citrate ---
    P({ id: 'acetic_acid',   family: 'acoh',    group: 'Tampons', name: 'Acide acétique glacial', formula: 'CH3COOH', cas: '64-19-7', mw: 60.05, kind: 'liquid', density: 1.049, stab: 'acetate', ghs: 'GHS02 · GHS05' }),
    P({ id: 'naoac_3h2o',    family: 'naoac',   group: 'Tampons', name: 'Acétate de sodium·3H₂O', formula: 'CH3COONa·3H2O', cas: '6131-90-4', mw: 136.08, stab: 'acetate' }),
    P({ id: 'naoac_anh',     family: 'naoac',   group: 'Tampons', name: 'Acétate de sodium anhydre', formula: 'CH3COONa', cas: '127-09-3', mw: 82.03, stab: 'acetate' }),
    P({ id: 'formic_acid',   family: 'hcooh',   group: 'Tampons', name: 'Acide formique',  formula: 'HCOOH',         cas: '64-18-6',    mw: 46.03, kind: 'liquid', density: 1.22, stab: 'formate', ghs: 'GHS02 · GHS05 · GHS06' }),
    P({ id: 'hcoona',        family: 'hcoona',  group: 'Tampons', name: 'Formiate de sodium', formula: 'HCOONa',     cas: '141-53-7',   mw: 68.01, stab: 'formate' }),
    P({ id: 'citric_h2o',    family: 'citric',  group: 'Tampons', name: 'Acide citrique·H₂O', formula: 'C6H8O7·H2O', cas: '5949-29-1',  mw: 210.14, stab: 'citrate', ghs: 'GHS07' }),
    P({ id: 'citric_anh',    family: 'citric',  group: 'Tampons', name: 'Acide citrique anhydre', formula: 'C6H8O7',  cas: '77-92-9',    mw: 192.12, stab: 'citrate', ghs: 'GHS07' }),
    P({ id: 'na3cit_2h2o',   family: 'na3cit',  group: 'Tampons', name: 'Citrate trisodique·2H₂O', formula: 'C6H5Na3O7·2H2O', cas: '6132-04-3', mw: 294.10, stab: 'citrate' }),
    // --- Tampons de Good, Tris ---
    P({ id: 'mes_h2o',       family: 'mes',     group: 'Tampons', name: 'MES·H₂O',         formula: 'C6H13NO4S·H2O', cas: '145224-94-8', mw: 213.25, stab: 'goods' }),
    P({ id: 'mes_anh',       family: 'mes',     group: 'Tampons', name: 'MES anhydre',     formula: 'C6H13NO4S',     cas: '4432-31-9',  mw: 195.24, stab: 'goods' }),
    P({ id: 'hepes',         family: 'hepes',   group: 'Tampons', name: 'HEPES',           formula: 'C8H18N2O4S',    cas: '7365-45-9',  mw: 238.30, stab: 'goods' }),
    P({ id: 'tris',          family: 'tris',    group: 'Tampons', name: 'Tris base',       formula: 'C4H11NO3',      cas: '77-86-1',    mw: 121.14, stab: 'tris', ghs: 'GHS07' }),
    P({ id: 'imidazole',     family: 'imidazole', group: 'Tampons', name: 'Imidazole',     formula: 'C3H4N2',        cas: '288-32-4',   mw: 68.08, stab: 'amino', ghs: 'GHS05 · GHS07 · GHS08' }),
    P({ id: 'glycine',       family: 'glycine', group: 'Tampons', name: 'Glycine',         formula: 'C2H5NO2',       cas: '56-40-6',    mw: 75.07, stab: 'amino' }),
    // --- Références RMN / étalons ---
    P({ id: 'dss',           family: 'dss',     group: 'Références RMN', name: 'DSS (sel de sodium)', formula: 'C6H15NaO3SSi', cas: '2039-96-5', mw: 218.32, stab: 'nmr_ref', note: 'Acide 4,4-diméthyl-4-silapentane-1-sulfonique, sel de Na. δ ¹H = 0,000 ppm.' }),
    P({ id: 'tsp_d4',        family: 'tsp',     group: 'Références RMN', name: 'TSP-d₄ (sel de sodium)', formula: 'C6H9D4NaO2Si', cas: '24493-21-8', mw: 172.27, stab: 'nmr_ref', note: 'Déplacement sensible au pH ; préférer le DSS en milieu biologique.' }),
    P({ id: 'maleic_acid',   family: 'maleic',  group: 'Références RMN', name: 'Acide maléique', formula: 'C4H4O4',      cas: '110-16-7',   mw: 116.07, stab: 'qnmr', ghs: 'GHS07', note: 'Étalon interne qRMN courant (singulet ≈ 6,3 ppm).' }),
    P({ id: 'd2o',           family: 'd2o',     group: 'Solvants', name: 'D₂O 99,9 %',     formula: 'D2O',           cas: '7789-20-0',  mw: 20.03, kind: 'liquid', density: 1.107, stab: 'd2o' }),
    // --- Additifs ---
    P({ id: 'nan3',          family: 'nan3',    group: 'Additifs', name: 'Azoture de sodium (NaN₃)', formula: 'NaN3',    cas: '26628-22-8', mw: 65.01, stab: 'azide', ghs: 'GHS06 · GHS08 · GHS09', note: 'Biocide. Mortel par ingestion / contact cutané.' }),
    P({ id: 'edta_na2_2h2o', family: 'edta',    group: 'Additifs', name: 'EDTA disodique·2H₂O', formula: 'C10H14N2Na2O8·2H2O', cas: '6381-92-6', mw: 372.24, stab: 'edta', ghs: 'GHS07 · GHS08' }),
    P({ id: 'dtt',           family: 'dtt',     group: 'Additifs', name: 'DTT (dithiothréitol)', formula: 'C4H10O2S2',   cas: '3483-12-3',  mw: 154.25, stab: 'reducing', ghs: 'GHS07' }),
    // --- Tampons complémentaires ---
    P({ id: 'mops',          family: 'mops',    group: 'Tampons', name: 'MOPS',            formula: 'C7H15NO4S',     cas: '1132-61-2',  mw: 209.26, stab: 'goods' }),
    P({ id: 'pipes',         family: 'pipes',   group: 'Tampons', name: 'PIPES',           formula: 'C8H18N2O6S2',   cas: '5625-37-6',  mw: 302.37, stab: 'goods' }),
    P({ id: 'bis_tris',      family: 'bistris', group: 'Tampons', name: 'Bis-Tris',        formula: 'C8H19NO5',      cas: '6976-37-0',  mw: 209.24, stab: 'goods' }),
    P({ id: 'tris_hcl',      family: 'trishcl', group: 'Tampons', name: 'Tris-HCl (sel)',  formula: 'C4H12ClNO3',    cas: '1185-53-1',  mw: 157.60, stab: 'tris' }),
    P({ id: 'boric_acid',    family: 'boric',   group: 'Tampons', name: 'Acide borique',   formula: 'H3BO3',         cas: '10043-35-3', mw: 61.83, stab: 'salt', ghs: 'GHS08' }),
    P({ id: 'nahco3',        family: 'nahco3',  group: 'Tampons', name: 'Bicarbonate de sodium', formula: 'NaHCO3',  cas: '144-55-8',   mw: 84.01, stab: 'generic' }),
    // --- Sels, détergents, stabilisants ---
    P({ id: 'mgcl2_6h2o',    family: 'mgcl2',   group: 'Sels',     name: 'MgCl₂·6H₂O',     formula: 'MgCl2·6H2O',    cas: '7791-18-6',  mw: 203.30, stab: 'salt' }),
    P({ id: 'mgso4_7h2o',    family: 'mgso4',   group: 'Sels',     name: 'MgSO₄·7H₂O',     formula: 'MgSO4·7H2O',    cas: '10034-99-8', mw: 246.47, stab: 'salt' }),
    P({ id: 'cacl2_2h2o',    family: 'cacl2',   group: 'Sels',     name: 'CaCl₂·2H₂O',     formula: 'CaCl2·2H2O',    cas: '10035-04-8', mw: 147.01, stab: 'salt', ghs: 'GHS07' }),
    P({ id: 'ammonium_sulfate', family: 'nh42so4', group: 'Sels',  name: 'Sulfate d’ammonium', formula: 'H8N2O4S',   cas: '7783-20-2',  mw: 132.14, stab: 'salt' }),
    P({ id: 'sds',           family: 'sds',     group: 'Détergents', name: 'SDS',          formula: 'C12H25NaO4S',   cas: '151-21-3',   mw: 288.38, stab: 'detergent', ghs: 'GHS02 · GHS05 · GHS07', note: 'Précipite au froid et en présence de potassium.' }),
    P({ id: 'triton_x100',   family: 'triton',  group: 'Détergents', name: 'Triton X-100', formula: 'C14H22O(C2H4O)n',              cas: '9002-93-1',  mw: 647, kind: 'liquid', density: 1.07, stab: 'detergent', ghs: 'GHS05 · GHS07 · GHS09', note: 'Masse molaire moyenne (polymère). Très visqueux : couper le cône, pipeter lentement.' }),
    P({ id: 'tween_20',      family: 'tween20', group: 'Détergents', name: 'Tween-20',     formula: 'C18H34O6(C2H4O)n',              cas: '9005-64-5',  mw: 1228, kind: 'liquid', density: 1.10, stab: 'detergent', note: 'Masse molaire moyenne (polymère). Visqueux : pipeter lentement.' }),
    P({ id: 'deoxycholate',  family: 'doc',     group: 'Détergents', name: 'Désoxycholate de sodium', formula: 'C24H39NaO4', cas: '302-95-4', mw: 414.55, stab: 'detergent', ghs: 'GHS07', note: 'Précipite en dessous de pH ≈ 8.' }),
    P({ id: 'glycerol',      family: 'glycerol', group: 'Additifs', name: 'Glycérol',      formula: 'C3H8O3',        cas: '56-81-5',    mw: 92.09, kind: 'liquid', density: 1.26, stab: 'generic', note: 'Visqueux : peser est plus juste que pipeter.' }),
    P({ id: 'urea',          family: 'urea',    group: 'Additifs', name: 'Urée',           formula: 'CH4N2O',        cas: '57-13-6',    mw: 60.06, stab: 'reducing', note: 'Se décompose en cyanate : préparer le jour même, ne pas chauffer.' }),
    P({ id: 'bme',           family: 'bme',     group: 'Additifs', name: 'β-Mercaptoéthanol', formula: 'C2H6OS',     cas: '60-24-2',    mw: 78.13, kind: 'liquid', density: 1.114, stab: 'reducing', ghs: 'GHS05 · GHS06 · GHS08 · GHS09', note: 'Sous hotte.' }),
    P({ id: 'tcep_hcl',      family: 'tcep',    group: 'Additifs', name: 'TCEP-HCl',       formula: 'C9H16ClO6P',    cas: '51805-45-9', mw: 286.65, stab: 'reducing', ghs: 'GHS05', note: 'Très acide en solution : neutraliser avant usage. Peu stable en tampon phosphate.' }),
    P({ id: 'egta',          family: 'egta',    group: 'Additifs', name: 'EGTA',           formula: 'C14H24N2O10',   cas: '67-42-5',    mw: 380.35, stab: 'edta' }),
    // --- v3 : produits des livres de recettes ---
    P({ id: 'na2co3',        family: 'na2co3',  group: 'Tampons', name: 'Carbonate de sodium', formula: 'Na2CO3',   cas: '497-19-8',   mw: 105.99, stab: 'generic', ghs: 'GHS07' }),
    P({ id: 'ches',          family: 'ches',    group: 'Tampons', name: 'CHES',            formula: 'C8H17NO3S',     cas: '103-47-9',   mw: 207.29, stab: 'goods' }),
    P({ id: 'koac',          family: 'koac',    group: 'Sels',    name: 'Acétate de potassium', formula: 'C2H3KO2', cas: '127-08-2',   mw: 98.14, stab: 'acetate' }),
    P({ id: 'nh4cl',         family: 'nh4cl',   group: 'Sels',    name: 'Chlorure d’ammonium', formula: 'NH4Cl',    cas: '12125-02-9', mw: 53.49, stab: 'salt', ghs: 'GHS07' }),
    P({ id: 'khco3',         family: 'khco3',   group: 'Sels',    name: 'Bicarbonate de potassium', formula: 'KHCO3', cas: '298-14-6', mw: 100.12, stab: 'generic' }),
    P({ id: 'glucose',       family: 'glucose', group: 'Additifs', name: 'Glucose',        formula: 'C6H12O6',       cas: '50-99-7',    mw: 180.16, stab: 'citrate' }),
    P({ id: 'glutathione',   family: 'gsh',     group: 'Additifs', name: 'Glutathion réduit', formula: 'C10H17N3O6S', cas: '70-18-8',  mw: 307.32, stab: 'reducing' }),
    P({ id: 'methanol',      family: 'meoh',    group: 'Solvants', name: 'Méthanol',       formula: 'CH4O',          cas: '67-56-1',    mw: 32.04, kind: 'liquid', density: 0.792, stab: 'generic', ghs: 'GHS02 · GHS06 · GHS08' }),
    P({ id: 'ethanol',       family: 'etoh',    group: 'Solvants', name: 'Éthanol absolu', formula: 'C2H6O',         cas: '64-17-5',    mw: 46.07, kind: 'liquid', density: 0.789, stab: 'generic', ghs: 'GHS02 · GHS07' }),
    P({ id: 'coomassie_r',   family: 'coomassie', group: 'Colorants', name: 'Bleu de Coomassie R-250', formula: 'C45H44N3NaO7S2', cas: '6104-59-2', mw: 825.97, stab: 'generic' }),
    P({ id: 'ponceau',       family: 'ponceau', group: 'Colorants', name: 'Rouge Ponceau S', formula: 'C22H12N4Na4O13S4', cas: '6226-79-5', mw: 760.57, stab: 'generic' }),
    P({ id: 'bpb',           family: 'bpb',     group: 'Colorants', name: 'Bleu de bromophénol', formula: 'C19H10Br4O5S', cas: '115-39-9', mw: 669.96, stab: 'generic' }),
    P({ id: 'ampicillin',    family: 'amp',     group: 'Antibiotiques', name: 'Ampicilline (sel de Na)', formula: 'C16H18N3NaO4S', cas: '69-52-3', mw: 371.39, stab: 'antibio', ghs: 'GHS08' }),
    P({ id: 'kanamycin',     family: 'kan',     group: 'Antibiotiques', name: 'Kanamycine (sulfate)', formula: 'C18H38N4O15S', cas: '25389-94-0', mw: 582.58, stab: 'antibio', ghs: 'GHS08' }),
    P({ id: 'chloramphenicol', family: 'cam',   group: 'Antibiotiques', name: 'Chloramphénicol', formula: 'C11H12Cl2N2O5', cas: '56-75-7', mw: 323.13, stab: 'antibio', ghs: 'GHS05 · GHS08' }),
    // Mélanges biologiques : pas de masse molaire utile, on les pèse en g/L (mix: true).
    P({ id: 'bsa',           family: 'bsa',     group: 'Biologie', name: 'BSA (albumine)', formula: 'protéine',      cas: '9048-46-8',  mw: 1000, mix: true, stab: 'media' }),
    P({ id: 'tryptone',      family: 'tryptone', group: 'Biologie', name: 'Tryptone',      formula: 'hydrolysat',    cas: '91079-40-2', mw: 1000, mix: true, stab: 'media' }),
    P({ id: 'yeast_extract', family: 'yeast',   group: 'Biologie', name: 'Extrait de levure', formula: 'extrait',    cas: '8013-01-2',  mw: 1000, mix: true, stab: 'media' }),
    P({ id: 'agar',          family: 'agar',    group: 'Biologie', name: 'Agar',           formula: 'polysaccharide', cas: '9002-18-0', mw: 1000, mix: true, stab: 'media' }),
    // --- Sels ---
    P({ id: 'nacl',          family: 'nacl',    group: 'Sels',     name: 'Chlorure de sodium', formula: 'NaCl',          cas: '7647-14-5',  mw: 58.44, stab: 'salt' }),
    P({ id: 'kcl',           family: 'kcl',     group: 'Sels',     name: 'Chlorure de potassium', formula: 'KCl',        cas: '7447-40-7',  mw: 74.55, stab: 'salt' }),
    // --- Acides / bases (ajustement du pH) ---
    P({ id: 'naoh',          family: 'naoh',    group: 'Acides & bases', name: 'Hydroxyde de sodium', formula: 'NaOH',   cas: '1310-73-2',  mw: 40.00, stab: 'base', ghs: 'GHS05' }),
    P({ id: 'hcl_37',        family: 'hcl',     group: 'Acides & bases', name: 'Acide chlorhydrique 37 %', formula: 'HCl', cas: '7647-01-0', mw: 36.46, kind: 'liquid', density: 1.19, assay: 37, stab: 'acid', ghs: 'GHS05 · GHS07' })
  ];

  // ---------------------------------------------------------------------------
  // Systèmes tampon. comp1/comp2 désignent une FAMILLE de produits (formes d'hydratation).
  // mode :
  //   two_solids       acide + base conjuguée, deux solides pesés
  //   acid_base_salt   acide liquide (prélevé en volume) + sel solide
  //   zwitterion_naoh  forme acide pesée, pH ajusté à la soude
  //   base_hcl         forme base pesée, pH ajusté à l'acide chlorhydrique
  // pka  : valeur pratique à 25 °C, force ionique modérée.
  // dpka : variation du pKa par °C.
  // pkas : polyacide dont les pKa se chevauchent (citrate) → bilan de charge complet. Valeurs
  //        apparentes à 0,1 M ajustées sur la table acide citrique / citrate de Sigma-Aldrich
  //        (Buffer Reference Center) ; écart < 0,05 unité de pH entre pH 3,0 et 6,2.
  // ---------------------------------------------------------------------------
  const BUFFER_SYSTEMS = {
    phosphate:   { id: 'phosphate',   shortName: 'Phosphate',   pka: 6.86, dpka: -0.0028, rangeMin: 5.8, rangeMax: 8.0, defaultPh: 7.0, mode: 'two_solids',      comp1: 'nah2po4', comp2: 'na2hpo4', stab: 'phosphate' },
    phosphate_k: { id: 'phosphate_k', shortName: 'Phosphate K', pka: 6.86, dpka: -0.0028, rangeMin: 5.8, rangeMax: 8.0, defaultPh: 7.0, mode: 'two_solids',      comp1: 'kh2po4',  comp2: 'k2hpo4',  stab: 'phosphate' },
    acetate:     { id: 'acetate',     shortName: 'Acétate',     pka: 4.76, dpka: 0.0002, rangeMin: 3.8, rangeMax: 5.8, defaultPh: 4.8, mode: 'acid_base_salt',  comp1: 'acoh',    comp2: 'naoac',   stab: 'acetate' },
    formate:     { id: 'formate',     shortName: 'Formiate',    pka: 3.75, dpka: 0, rangeMin: 2.8, rangeMax: 4.8, defaultPh: 3.8, mode: 'acid_base_salt',  comp1: 'hcooh',   comp2: 'hcoona',  stab: 'formate' },
    citrate:     { id: 'citrate',     shortName: 'Citrate',     pka: 4.39, pkas: [2.97, 4.39, 5.73], dpka: 0, rangeMin: 3.0, rangeMax: 6.2, defaultPh: 5.0, mode: 'two_solids',      comp1: 'citric',  comp2: 'na3cit',  stab: 'citrate' },
    mes:         { id: 'mes',         shortName: 'MES',         pka: 6.15, dpka: -0.011, rangeMin: 5.5, rangeMax: 6.7, defaultPh: 6.1, mode: 'zwitterion_naoh', comp1: 'mes',     titrant: 'NaOH', stab: 'goods' },
    hepes:       { id: 'hepes',       shortName: 'HEPES',       pka: 7.55, dpka: -0.014, rangeMin: 6.8, rangeMax: 8.2, defaultPh: 7.5, mode: 'zwitterion_naoh', comp1: 'hepes',   titrant: 'NaOH', stab: 'goods' },
    bistris:     { id: 'bistris',     shortName: 'Bis-Tris',    pka: 6.50, dpka: -0.012, rangeMin: 5.8, rangeMax: 7.2, defaultPh: 6.5, mode: 'base_hcl',        comp1: 'bistris', titrant: 'HCl',  stab: 'goods' },
    pipes:       { id: 'pipes',       shortName: 'PIPES',       pka: 6.76, dpka: -0.0085, rangeMin: 6.1, rangeMax: 7.5, defaultPh: 6.8, mode: 'zwitterion_naoh', comp1: 'pipes',  titrant: 'NaOH', stab: 'goods' },
    mops:        { id: 'mops',        shortName: 'MOPS',        pka: 7.20, dpka: -0.015, rangeMin: 6.5, rangeMax: 7.9, defaultPh: 7.2, mode: 'zwitterion_naoh', comp1: 'mops',    titrant: 'NaOH', stab: 'goods' },
    borate:      { id: 'borate',      shortName: 'Borate',      pka: 9.24, dpka: -0.018, rangeMin: 8.3, rangeMax: 10.2, defaultPh: 9.0, mode: 'zwitterion_naoh', comp1: 'boric',  titrant: 'NaOH', stab: 'salt' },
    ches:        { id: 'ches',        shortName: 'CHES',        pka: 9.45, dpka: -0.009, rangeMin: 8.6, rangeMax: 10.0, defaultPh: 9.3, mode: 'zwitterion_naoh', comp1: 'ches',   titrant: 'NaOH', stab: 'goods' },
    carbonate:   { id: 'carbonate',   shortName: 'Carbonate',   pka: 10.0, dpka: -0.009, rangeMin: 9.2, rangeMax: 10.8, defaultPh: 9.6, mode: 'two_solids',      comp1: 'nahco3', comp2: 'na2co3', stab: 'generic' },
    tris:        { id: 'tris',        shortName: 'Tris-HCl',    pka: 8.06, dpka: -0.028, rangeMin: 7.0, rangeMax: 9.0, defaultPh: 8.0, mode: 'base_hcl',        comp1: 'tris',    titrant: 'HCl',  stab: 'tris' }
  };

  // ---------------------------------------------------------------------------
  // Profils de métadonnées d'échantillon. Le profil actif détermine les champs
  // affichés dans les formulaires ; toutes les clés connues restent conservées.
  // ---------------------------------------------------------------------------
  const META_PROFILES = {
    generic: {
      lbl: 'Générique',
      fields: [
        { k: 'origin',    lbl: 'Origine / source',   ph: 'Fournisseur, site, patient…' },
        { k: 'batch',     lbl: 'Lot / série',         ph: 'L-2026-04' },
        { k: 'condition', lbl: 'Condition',           ph: 'Contrôle, traité…' },
        { k: 'timepoint', lbl: 'Temps',               ph: 'T0, 24 h…' },
        { k: 'matrix',    lbl: 'Matrice',             ph: 'Plasma, extrait…' },
        { k: 'rep',       lbl: 'Réplicat',            ph: 'R1' }
      ]
    },
    vine: {
      lbl: 'Vigne & vin',
      fields: [
        { k: 'cultivar', lbl: 'Cépage',                    ph: 'Cabernet Sauvignon', list: 'cultivar-presets' },
        { k: 'plot',     lbl: 'Parcelle / bloc',           ph: 'P12 · rang 4' },
        { k: 'vintage',  lbl: 'Millésime',                 ph: '2026', numeric: true },
        { k: 'stage',    lbl: 'Stade phénologique (BBCH)', ph: 'BBCH 85 · Fin véraison', list: 'stage-presets' },
        { k: 'matrix',   lbl: 'Matrice',                   ph: 'Baie', list: 'matrix-presets' },
        { k: 'rep',      lbl: 'Réplicat',                  ph: 'R1' }
      ]
    }
  };

  const BMData = { STORAGE, STABILITY, PRODUCTS, BUFFER_SYSTEMS, META_PROFILES };
  if (typeof module !== 'undefined' && module.exports) module.exports = BMData;
  else root.BMData = BMData;
})(typeof globalThis !== 'undefined' ? globalThis : this);
