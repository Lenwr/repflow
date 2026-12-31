export const levels: Record<string, string> = {
  beginner: "Débutant",
  intermediate: "Intermédiaire",
  advanced: "Avancé",
};
export const patterns: Record<string, string> = {
  Stretch: "Étirements",
  Mobility: "Mobilité",
  Isolation: "Isolation",
  Pull: "Tirage",
  "Hip Abduction": "Abduction de hanche",
  Hinge: "Charnière de hanche",
  Rotation: "Rotation",
  Squat: "Squat",
  Push: "Poussée",
  Lunge: "Fente",
  Plyometric: "Pliométrie",
  Cardio: "Cardio",
  Core: "Gainage et abdominaux",
  Carry: "Portage",
};
export function locations(gear: string[], slug: string) {
  if (/swim|hiking|trail-run/.test(slug)) return ["Extérieur"];
  const places = ["Salle"];
  if (
    !gear.some((g) =>
      [
        "machine",
        "cable",
        "barbell",
        "squat rack",
        "landmine",
        "sled",
        "battle ropes",
      ].includes(g),
    )
  ) {
    places.push("Maison");
    if (!gear.includes("chair") && !gear.includes("wall"))
      places.push("Extérieur");
  }
  return places;
}
// Repères par famille, les variantes précises restent visibles dans la vidéo.
const cues: [RegExp, string][] = [
  [
    /dead-hang/,
    "Saisissez la barre à deux mains, avec un appui sous les pieds au départ.|Retirez les pieds de l’appui et restez suspendu sans balancement.|Reprenez appui avant de relâcher la barre.",
  ],
  [
    /wall-sit/,
    "Placez le dos contre un mur, pieds légèrement avancés.|Glissez le long du mur en fléchissant les genoux.|Tenez la position en respirant, puis remontez en poussant dans les pieds.",
  ],
  [
    /hip-adduction|adductor-squeeze/,
    "Stabilisez le bassin et placez les jambes contre la résistance.|Rapprochez les cuisses en maintenant le buste immobile.|Relâchez la pression progressivement.",
  ],
  [
    /bird-dog/,
    "Placez les mains sous les épaules et les genoux sous les hanches.|Allongez un bras et la jambe opposée sans tourner le bassin.|Revenez à quatre pattes et changez de côté.",
  ],
  [
    /dead-bug/,
    "Sur le dos, levez les bras et repliez les jambes à angle droit.|Abaissez lentement un bras et la jambe opposée sans creuser le dos.|Ramenez-les au centre puis inversez les côtés.",
  ],
  [
    /mountain-climber/,
    "Placez les mains sous les épaules, corps en planche.|Avancez un genou vers la poitrine sans remonter le bassin.|Ramenez le pied en arrière et alternez les jambes.",
  ],
  [
    /pallof/,
    "Tenez la poignée contre la poitrine, de profil par rapport à la résistance.|Tendez les bras devant vous en empêchant le buste de tourner.|Ramenez les mains contre la poitrine puis changez de côté.",
  ],
  [
    /l-sit/,
    "Prenez appui sur les mains, bras tendus.|Repoussez le support pour décoller le bassin et tendre les jambes devant vous.|Maintenez les jambes levées puis reposez les pieds doucement.",
  ],
  [
    /rollout|body-saw/,
    "Contractez le ventre et gardez le bassin stable.|Éloignez les points d’appui sans laisser le bas du dos se creuser.|Rapprochez les appuis pour revenir au départ.",
  ],
  [
    /toes-to-bar/,
    "Suspendez-vous à la barre en stabilisant les épaules.|Enroulez le bassin et levez les pieds vers la barre.|Freinez le retour pour limiter le balancement.",
  ],
  [
    /hip-abduction/,
    "Placez le bassin dans la position montrée et stabilisez le tronc.|Écartez la jambe ou les deux cuisses contre la résistance.|Contrôlez le retour vers le centre.",
  ],
  [
    /step-up|step-over/,
    "Posez tout le pied sur le support.|Poussez dans ce pied pour monter sur le support sans élan.|Contrôlez la descente en gardant le genou aligné avec le pied.",
  ],
  [
    /side-bend/,
    "Gardez la tête dans l’axe du buste et le bassin stable.|Inclinez le tronc sur le côté sans pivoter les épaules.|Revenez dans l’axe en contractant le côté opposé.",
  ],
  [
    /face-pull/,
    "Saisissez la corde à deux mains, bras tendus devant vous.|Tirez les mains de chaque côté du visage en ouvrant les coudes.|Accompagnez le retour des bras vers l’avant.",
  ],
  [
    /upright-row/,
    "Placez la charge devant les cuisses et gardez le buste droit.|Guidez la charge le long du corps en montant les coudes dans une amplitude confortable.|Redescendez lentement sans balancer le buste.",
  ],
  [
    /sit-up|situp/,
    "Installez-vous sur le dos en plaçant les jambes comme sur le poster.|Expirez et redressez le buste en rapprochant les côtes du bassin.|Déroulez le dos progressivement vers le support.",
  ],
  [
    /back-extension/,
    "Stabilisez les jambes et placez le bassin contre le support.|Inclinez le buste depuis les hanches sans arrondir le dos.|Redressez-vous jusqu’à l’alignement du buste avec les jambes.",
  ],
  [
    /hip-extension|glute-kickback/,
    "Gardez le bassin de face et les abdominaux engagés.|Repoussez la jambe vers l’arrière sans creuser le bas du dos.|Ramenez le genou sous la hanche avec contrôle.",
  ],
  [
    /step-down/,
    "Prenez appui sur une jambe au bord du support.|Pliez la jambe en appui pour descendre le pied libre vers le sol.|Poussez dans le pied en appui pour remonter.",
  ],
  [
    /pullover/,
    "Gardez les coudes légèrement déverrouillés et stabilisez les côtes.|Déplacez les bras en arc de cercle depuis les épaules comme sur la démonstration.|Contrôlez le retour sans accentuer la cambrure.",
  ],

  [
    /neck-curl/,
    "Allongez-vous sur le dos selon la démonstration.|Rentrez doucement le menton puis décollez légèrement la tête sans élan.|Reposez la tête lentement.",
  ],
  [
    /scapular-pull-up/,
    "Suspendez-vous à la barre, bras tendus.|Abaissez les omoplates pour soulever légèrement le corps sans plier les coudes.|Relâchez doucement les épaules.",
  ],
  [
    /negative-pull-up/,
    "Commencez en haut de la traction, menton au-dessus de la barre.|Freinez la descente en ouvrant progressivement les coudes.|Reprenez appui avant de vous replacer en haut.",
  ],
  [
    /dip-bar-knee-raise/,
    "Tenez-vous en appui sur les barres, bras tendus.|Montez les genoux vers le buste sans balancer les jambes.|Redescendez lentement en gardant les épaules basses.",
  ],
  [
    /dumbbell-leg-extension/,
    "Asseyez-vous au bord du banc, haltère maintenu entre les pieds.|Dépliez les genoux sans décoller les cuisses.|Redescendez les pieds avec contrôle.",
  ],
  [
    /muscle-up/,
    "Suspendez-vous à la barre en prise pronation.|Tirez le buste au-dessus de la barre, puis basculez les épaules vers l’avant.|Poussez sur la barre pour tendre les bras et contrôlez la descente.",
  ],
  [
    /handstand.*push/,
    "Prenez appui sur les mains, pieds contre le mur.|Pliez les coudes pour descendre la tête vers le sol sans y transférer votre poids.|Repoussez le sol pour remonter en gardant le buste aligné.",
  ],
  [
    /handstand/,
    "Placez les mains au sol à largeur d’épaules, pieds contre le mur.|Repoussez le sol et gardez le bassin au-dessus des épaules.|Maintenez la position en respirant puis reposez les pieds un à un.",
  ],
  [
    /pull-up|chin-up/,
    "Suspendez-vous à la barre avec la prise montrée.|Abaissez les épaules puis tirez les coudes vers le bas pour monter le buste.|Redescendez lentement sans vous balancer.",
  ],
  [
    /push-up|press-up/,
    "Prenez appui sur les mains comme sur le poster et stabilisez le bassin.|Pliez les coudes pour rapprocher la poitrine du support.|Repoussez le support en gardant la tête et le buste alignés.",
  ],
  [
    /\bdips?\b/,
    "Prenez appui sur les mains, épaules basses.|Pliez les coudes vers l’arrière et descendez dans une amplitude confortable.|Poussez sur les mains pour revenir en appui.",
  ],
  [
    /bench-press|chest-press|floor-press/,
    "Stabilisez les omoplates contre le support et alignez les poignets avec les avant-bras.|Poussez la charge devant la poitrine en tendant les bras.|Ramenez-la vers la poitrine en contrôlant la flexion des coudes.",
  ],
  [
    /shoulder-press|overhead-press|military-press/,
    "Placez la charge à hauteur des épaules, poignets au-dessus des coudes.|Poussez vers le haut sans cambrer le dos.|Redescendez à hauteur des épaules en contrôlant la charge.",
  ],
  [
    /leg-press/,
    "Placez les pieds sur la plateforme et gardez le bassin contre le dossier.|Fléchissez les jambes sans décoller les talons ni le bassin.|Repoussez la plateforme sans verrouiller brutalement les genoux.",
  ],
  [
    /pulldown/,
    "Stabilisez le buste et saisissez la poignée avec la prise indiquée.|Tirez vers le bas sans basculer le buste en arrière.|Laissez les bras remonter progressivement.",
  ],
  [
    /\brows?\b/,
    "Gardez la nuque dans le prolongement du dos et stabilisez le bassin.|Ramenez les coudes vers l’arrière en rapprochant les omoplates.|Allongez les bras sans relâcher la charge.",
  ],
  [
    /deadlift|good-morning|hip-hinge|rack-pull/,
    "Prenez appui sur toute la plante du pied et stabilisez le tronc.|Reculez les hanches en inclinant le buste, dos neutre et charge près du corps.|Poussez dans le sol et ramenez les hanches vers l’avant pour vous redresser.",
  ],
  [
    /hip-thrust|glute-bridge/,
    "Placez les pieds en appui et fléchissez les genoux.|Poussez dans les talons et contractez les fessiers pour soulever le bassin.|Arrêtez avant de cambrer le dos, puis redescendez doucement.",
  ],
  [
    /leg-curl|hamstring-curl|nordic-curl/,
    "Stabilisez le bassin et placez les appuis comme sur la vidéo.|Utilisez les muscles derrière les cuisses pour contrôler la flexion des genoux.|Freinez le retour vers les jambes tendues.",
  ],
  [
    /wrist-curl/,
    "Immobilisez les avant-bras, poignets libres.|Mobilisez les poignets dans le sens montré sans déplacer les coudes.|Revenez lentement à la position initiale.",
  ],
  [
    /curl/,
    "Gardez les bras stables et les poignets alignés.|Pliez les coudes en rapprochant les mains des épaules, sans élan.|Dépliez les coudes en freinant la descente.",
  ],
  [
    /tricep|pushdown|push-down|skullcrusher/,
    "Gardez les bras stables et les coudes orientés comme sur la démonstration.|Tendez les coudes sans balancer le buste.|Repliez les avant-bras lentement.",
  ],
  [
    /leg-extension/,
    "Alignez les genoux avec l’axe de la machine, tibias contre le rouleau.|Tendez les jambes sans décoller les hanches du siège.|Freinez la descente du rouleau.",
  ],
  [
    /tibialis-raise/,
    "Gardez les talons en appui.|Relevez l’avant des pieds vers les tibias.|Reposez les pointes de pieds lentement.",
  ],
  [
    /calf-raise/,
    "Répartissez la pression sur l’avant des pieds.|Montez les talons en gardant les chevilles alignées.|Redescendez lentement sans rebond.",
  ],
  [
    /lateral-raise|front-raise/,
    "Gardez le buste immobile et les coudes légèrement fléchis.|Élevez les bras dans la direction montrée, sans hausser les épaules.|Redescendez en contrôlant la charge.",
  ],
  [
    /shrug/,
    "Gardez les bras allongés et la tête droite.|Haussez les épaules vers les oreilles sans les faire rouler.|Abaissez lentement les épaules.",
  ],
  [
    /reverse-fly|rear-delt/,
    "Stabilisez le buste, coudes légèrement fléchis.|Écartez les bras en les orientant vers l’arrière.|Ramenez les bras en contrôlant la résistance.",
  ],
  [
    /\bfly\b/,
    "Gardez les coudes légèrement fléchis et les épaules basses.|Rapprochez les bras devant la poitrine en dessinant un arc.|Ouvrez les bras sans forcer l’étirement.",
  ],
  [
    /hanging-leg-raise|knee-raise/,
    "Stabilisez le haut du corps sur les appuis indiqués.|Rapprochez les jambes du buste en enroulant légèrement le bassin.|Redescendez sans prendre d’élan.",
  ],
  [
    /plank/,
    "Prenez les appuis indiqués et alignez la tête, le buste et le bassin.|Contractez le ventre pour empêcher le bassin de s’affaisser.|Respirez régulièrement et gardez cet alignement pendant la variante.",
  ],
  [
    /crunch/,
    "Placez les appuis comme sur le poster et relâchez la nuque.|Expirez en rapprochant les côtes du bassin.|Revenez lentement sans tirer sur la tête.",
  ],
  [
    /swing/,
    "Tenez la charge devant le bassin et reculez les hanches.|Étendez les hanches pour donner de l’élan à la charge, bras relâchés.|Accompagnez son retour en reculant de nouveau les hanches.",
  ],
];
const actions: Record<string, string> = {
  Squat:
    "Fléchissez les hanches et les genoux en gardant les pieds en appui.|Gardez les genoux dans l’axe des pieds, puis poussez dans le sol pour remonter.",
  Lunge:
    "Décalez les pieds dans la direction montrée et fléchissez les jambes.|Gardez le genou aligné avec le pied en appui et repoussez le sol pour revenir.",
  Stretch:
    "Prenez progressivement la position jusqu’à ressentir une tension légère.|Respirez sans rebond puis quittez la position doucement.",
  Mobility:
    "Déplacez lentement l’articulation dans la direction montrée en stabilisant le reste du corps.|Revenez sans forcer en fin d’amplitude.",
  Plyometric:
    "Préparez l’impulsion en fléchissant les articulations en appui.|Effectuez le mouvement explosif puis amortissez la réception avant de recommencer.",
  Core: "Contractez la sangle abdominale en gardant le bassin sous contrôle.|Respirez régulièrement et évitez de creuser le bas du dos.",
  Carry:
    "Stabilisez la charge contre la gravité et gardez le buste droit.|Avancez à petits pas réguliers puis reposez la charge avec contrôle.",
  Cardio:
    "Commencez à allure modérée et reproduisez le cycle visible dans la vidéo.|Gardez un rythme régulier et ralentissez progressivement en fin de série.",
  Rotation:
    "Orientez le mouvement autour de l’axe montré en gardant les appuis stables.|Contrôlez le retour sans vous aider de l’élan.",
  "Hip Abduction":
    "Éloignez la jambe de l’axe du corps sans basculer le bassin.|Ramenez-la lentement en freinant la résistance.",
  Hinge:
    "Reculez le bassin en inclinant le buste depuis les hanches.|Ramenez les hanches vers l’avant sans accentuer la cambrure.",
  Isolation:
    "Mobilisez l’articulation ciblée sans entraîner le reste du corps.|Marquez une courte pause puis freinez le retour.",
  Push: "Repoussez la charge ou le support en gardant les appuis stables.|Contrôlez le trajet inverse sans relâcher le tronc.",
  Pull: "Tirez dans la direction indiquée en gardant les épaules stables.|Accompagnez le retour sans laisser la résistance vous entraîner.",
};
export function frenchSteps(slug: string, pattern: string) {
  const specific =
    !["Stretch", "Mobility", "Cardio"].includes(pattern) &&
    cues.find(([re]) => re.test(slug))?.[1];
  return (
    specific ||
    "Reprenez les appuis et la position de départ du poster.|" +
      (actions[pattern] ??
        "Suivez le trajet montré dans la vidéo.|Revenez lentement à la position initiale.")
  ).split("|");
}
