export function localizeVideoName(name: string) {
  return name
    .replace("Nordic curl inversé", "Flexion nordique inversée")
    .replace("Leg curl (allongé)", "Flexion des jambes en position allongée")
    .replace("Leg curl", "Flexion des jambes")
    .replace("Hip thrust", "Poussée de hanches")
    .replace(
      "Split squat à la Smith machine",
      "Fente statique à la barre guidée",
    )
    .replace(
      "Pullover avec haltère en travers du banc",
      "Extension derrière la tête avec haltère en travers du banc",
    )
    .replace(
      "Oiseau arrière à la machine pec deck",
      "Écarté inversé à la machine",
    )
    .replace(" (Face pull)", "")
    .replace(/^Shrugs/, "Haussements d’épaules")
    .replace(/^Rowing/, "Tirage horizontal")
    .replace("Curls biceps alternés", "Flexions alternées des biceps")
    .replace("Curl biceps", "Flexion des biceps")
    .replace(/^Curls?/, "Flexion des biceps");
}

// Repères communs aux variantes d’une famille. Les détails de prise et
// d’appui restent ceux de la démonstration choisie.
const guides: [RegExp, string, string, string][] = [
  [
    /contraction statique|étreinte du ballon/,
    "Placez les mains face à face devant la poitrine.",
    "Pressez les mains ou le ballon entre vos paumes sans remonter les épaules.",
    "Respirez pendant le maintien puis relâchez progressivement.",
  ],
  [
    /pas avant|pas arrière|pas du skieur/,
    "Fléchissez légèrement les jambes et répartissez le poids entre vos deux pieds.",
    "Déplacez un pied dans la direction indiquée en transférant progressivement votre poids.",
    "Ramenez les pieds sous le bassin et alternez les appuis.",
  ],
  [
    /équilibre sur plateau|glissement sur plateforme/,
    "Placez-vous près d’un appui stable et gardez les genoux souples.",
    "Déplacez doucement le poids du corps en contrôlant l’inclinaison du support.",
    "Retrouvez l’équilibre avant de changer de direction.",
  ],
  [
    /mouvement du skieur/,
    "Tenez la barre devant les cuisses, pieds écartés à largeur d’épaules.",
    "Fléchissez les jambes puis donnez une impulsion pour accompagner la barre vers le haut.",
    "Amortissez la réception et stabilisez la barre avant de repartir.",
  ],
  [
    /pont avec montée/,
    "Allongez-vous sur le dos et soulevez le bassin en appui sur les pieds.",
    "Ramenez un genou vers le côté opposé sans laisser retomber les hanches.",
    "Reposez le pied puis alternez.",
  ],
  [
    /projection de judo/,
    "Tenez la poignée de côté par rapport à la poulie.",
    "Pivotez le buste en tirant la poignée en diagonale et laissez le pied arrière accompagner le mouvement.",
    "Contrôlez le retour avant de changer de côté.",
  ],
  [
    /position du crabe/,
    "En appui sur les mains et les pieds, décollez les hanches.",
    "Levez un pied et cherchez à le toucher avec la main opposée.",
    "Retrouvez les quatre appuis avant de changer de côté.",
  ],
  [
    /croix de fer/,
    "Tenez les haltères sur les côtés, épaules basses.",
    "Écartez les bras pour dessiner une croix, sans dépasser votre amplitude confortable.",
    "Ramenez les bras avec contrôle.",
  ],
  [
    /ascenseur/,
    "Debout, écartez les pieds à largeur d’épaules et déverrouillez les genoux.",
    "Reculez les hanches pour incliner le buste sans arrondir le dos.",
    "Redressez-vous en poussant dans le sol.",
  ],
  [
    /drapeau humain|équilibre sur les mains|équilibre stalder|bascule suspendue/,
    "Travaillez cette figure avancée avec une parade et un support adapté.",
    "Installez les appuis de la démonstration et transférez progressivement le poids sur les bras.",
    "Gardez le contrôle des épaules et revenez avec assistance avant de perdre l’équilibre.",
  ],
  [
    /montées de genoux/,
    "Posez les mains contre le mur et alignez le buste avec la jambe d’appui.",
    "Montez un genou vers la poitrine sans creuser le dos.",
    "Reposez le pied et alternez les côtés.",
  ],
  [
    /genoux contre la poitrine/,
    "Allongez-vous sur le dos et repliez les jambes.",
    "Entourez les genoux avec les bras et rapprochez-les doucement du buste.",
    "Respirez puis relâchez une jambe à la fois.",
  ],
  [
    /moulin/,
    "À vide, répétez la position des pieds et des bras montrée avant de prendre une charge.",
    "Décalez les hanches et inclinez le buste en gardant le bras supérieur stable.",
    "Redressez-vous en ramenant le bassin au centre.",
  ],
  [
    /passage en huit/,
    "Écartez les pieds et fléchissez les jambes, dos neutre.",
    "Passez la charge entre les jambes et changez de main derrière la cuisse.",
    "Contournez l’autre jambe pour achever le huit.",
  ],
  [
    /enchaînement du pirate/,
    "Tenez la charge d’une main, jambes légèrement fléchies.",
    "Amenez la charge près de l’épaule, coude près du corps, puis développez vers le haut.",
    "Redescendez par l’épaule avant de changer de côté.",
  ],
  [
    /passage (au-dessus|sur barre)/,
    "Travaillez la transition sur une barre adaptée avec assistance si nécessaire.",
    "Tirez le buste vers la barre puis amenez les épaules au-dessus des mains.",
    "Poussez pour vous stabiliser en appui puis redescendez avec contrôle.",
  ],
  [
    /équerre au sol|maintien en v/,
    "Asseyez-vous, jambes devant vous et dos allongé.",
    "Engagez les abdominaux et décollez les pieds dans la position montrée.",
    "Maintenez en respirant puis reposez doucement les talons.",
  ],
  [
    /crochet gauche/,
    "Placez les mains en garde et fléchissez légèrement les genoux.",
    "Faites pivoter le pied et la hanche gauches pour guider le poing en arc de cercle.",
    "Ramenez la main en garde sans perdre l’équilibre.",
  ],
  [
    /pont de londres/,
    "Vérifiez l’ancrage haut de la corde et saisissez-la à deux mains.",
    "Inclinez légèrement le buste en gardant les abdominaux engagés et mettez la corde en tension.",
    "Revenez en contrôlant le transfert de poids.",
  ],
  [
    /marche en chaise/,
    "Calez le dos contre le mur et fléchissez les genoux.",
    "Décollez un pied à la fois sans laisser le bassin basculer.",
    "Reposez le pied avant de lever l’autre.",
  ],
  [
    /lancer au sol|réception et lancer/,
    "Prévoyez une zone libre et utilisez un ballon adapté au lancer.",
    "Montez le ballon au-dessus de la tête puis accompagnez le lancer avec le tronc.",
    "Attendez que le ballon soit sous contrôle avant de le reprendre.",
  ],
  [
    /appui à un bras/,
    "Face au mur, posez une paume devant l’épaule.",
    "Inclinez légèrement le corps vers le mur en gardant le bras tendu.",
    "Repoussez le mur pour vous redresser puis changez de main.",
  ],
  [
    /mobilisation des épaules/,
    "Placez les mains sur le rouleau dans la position montrée.",
    "Faites rouler le support en allongeant les bras, sans crisper la nuque.",
    "Ramenez le rouleau en gardant le bassin stable.",
  ],
  [
    /montée à la corde/,
    "Vérifiez l’ancrage et apprenez le blocage de la corde avec les pieds près du sol.",
    "Rapprochez les genoux puis poussez sur les jambes pour remonter les mains.",
    "Descendez par petites étapes en gardant la corde bloquée entre les pieds.",
  ],
  [
    /relevé latéral des hanches|relevé vertical de jambes/,
    "Prenez appui sur les barres et abaissez les épaules.",
    "Soulevez les jambes dans la direction montrée sans vous balancer.",
    "Ramenez les jambes sous le bassin en freinant la descente.",
  ],
  [
    /toucher des .*pieds/,
    "Placez les pieds comme indiqué, genoux souples.",
    "Inclinez le buste depuis les hanches et rapprochez les mains des pieds sans forcer.",
    "Redressez-vous lentement en gardant les appuis stables.",
  ],
  [
    /frappe à la masse/,
    "Utilisez une cible adaptée dans une zone dégagée et prenez la masse à deux mains.",
    "Guidez la masse vers la cible avec une rotation contrôlée du tronc.",
    "Maîtrisez le rebond avant de replacer les mains.",
  ],
  [
    /archer debout/,
    "Tendez les bras devant vous à hauteur des épaules.",
    "Tournez le buste en ramenant un coude en arrière comme pour tendre un arc.",
    "Revenez face à vous puis inversez le mouvement.",
  ],
  [
    /extension abdominale/,
    "Saisissez les sangles et alignez les épaules avec les hanches.",
    "Avancez les bras en laissant le corps s’incliner sans creuser le dos.",
    "Ramenez les mains vers vous pour retrouver la position initiale.",
  ],
  [
    /balancement à 360/,
    "Tendez les bras devant vous, genoux légèrement fléchis.",
    "Dessinez un cercle avec les bras en accompagnant le geste avec le buste.",
    "Réduisez progressivement le cercle avant d’inverser le sens.",
  ],
  [
    /retournement de pneu/,
    "Choisissez un pneu adapté et dégagez la zone devant vous.",
    "Fléchissez les jambes et poussez dans le sol pour redresser le pneu sans tirer avec les seuls bras.",
    "Changez la position des mains pour pousser le pneu vers l’avant et restez hors de sa trajectoire.",
  ],
  [
    /pas à genoux/,
    "Stabilisez le bassin en position à genoux et tenez la charge devant vous.",
    "Accompagnez la montée des bras sans cambrer le dos.",
    "Contrôlez le retour des bras avant de changer d’appui.",
  ],
  [
    /pallof/,
    "Placez-vous de côté par rapport au point d’ancrage, mains devant la poitrine.",
    "Tendez les bras dans la direction montrée en résistant à la rotation.",
    "Ramenez les mains près du corps puis inversez le côté.",
  ],
  [
    /cercles/,
    "Stabilisez le reste du corps et relâchez la zone à mobiliser.",
    "Dessinez de petits cercles réguliers, sans forcer l’amplitude.",
    "Ralentissez avant de changer de sens.",
  ],
  [
    /relevé en v |relevé en v$|portefeuille|fermeture en v/,
    "Allongez les jambes et engagez la sangle abdominale.",
    "Rapprochez le buste et les jambes en soufflant pour former un V.",
    "Éloignez-les progressivement, sans élan.",
  ],
  [
    /relevé de pointe|relevé des pointes/,
    "Gardez les talons en appui et le buste stable.",
    "Relevez l’avant des pieds en rapprochant les orteils des tibias.",
    "Reposez doucement les pointes des pieds.",
  ],
  [
    /pronation de|supination de/,
    "Gardez le coude stable et le poignet droit.",
    "Faites pivoter l’avant-bras pour orienter la paume comme sur la démonstration.",
    "Revenez lentement sans déplacer l’épaule.",
  ],
  [
    /burpee/,
    "Fléchissez les jambes et posez les mains devant les pieds.",
    "Reculez les pieds pour passer en planche, puis ramenez-les près des mains.",
    "Redressez-vous et reprenez vos appuis avant de recommencer.",
  ],
  [
    /marche des mains/,
    "Penchez-vous pour poser les mains au sol en fléchissant les genoux si nécessaire.",
    "Avancez les mains par petits pas vers la position de planche.",
    "Rapprochez les mains et les pieds avant de vous redresser.",
  ],
  [
    /marche de l’ours|grimpeur au sol/,
    "Placez les mains sous les épaules et prenez appui sur les pointes des pieds.",
    "Avancez un genou vers le buste en gardant le bassin stable.",
    "Alternez les côtés à un rythme que vous pouvez contrôler.",
  ],
  [
    /extension croisée/,
    "Allongez-vous sur le dos, bras levés et genoux pliés au-dessus des hanches.",
    "Éloignez simultanément un bras et la jambe opposée sans creuser le dos.",
    "Ramenez-les au centre puis inversez les côtés.",
  ],
  [
    /extension inversée|élévation des jambes sur le ventre/,
    "Prenez appui sur le ventre et stabilisez le tronc.",
    "Soulevez les jambes en contractant les fessiers, sans dépasser l’alignement du buste.",
    "Abaissez les jambes sans les balancer.",
  ],
  [
    /serrage des mains/,
    "Placez la résistance dans la paume, poignet droit.",
    "Refermez les doigts progressivement sans bouger l’avant-bras.",
    "Ouvrez lentement la main en contrôlant la résistance.",
  ],
  [
    /bascule du bassin/,
    "Adoptez la position montrée et relâchez les épaules.",
    "En expirant, ramenez doucement le pubis vers le nombril pour réduire la courbure lombaire.",
    "Inspirez en retrouvant une position neutre.",
  ],
  [
    /poussées? de poitrine|passe à hauteur|lancer depuis la poitrine/,
    "Tenez le ballon devant la poitrine, coudes fléchis.",
    "Poussez avec les deux bras dans la direction montrée, dans un espace dégagé.",
    "Retrouvez vos appuis avant de reprendre le ballon.",
  ],
  [
    /ondulations de cordes/,
    "Saisissez les extrémités des cordes, pieds écartés et genoux souples.",
    "Levez et abaissez les bras pour transmettre une vague le long des cordes.",
    "Maintenez un rythme régulier sans balancer le buste.",
  ],
  [
    /battements/,
    "Allongez le corps et stabilisez le bassin.",
    "Alternez de petits mouvements des jambes à partir des hanches.",
    "Gardez une respiration régulière et réduisez l’amplitude si le dos se creuse.",
  ],
  [
    /balancement des hanches/,
    "Tenez la poignée et reculez les hanches en gardant le dos neutre.",
    "Redressez les hanches pour donner l’impulsion, bras relâchés.",
    "Accompagnez le retour de la charge en reculant à nouveau les hanches.",
  ],
  [
    /relevé partiel|coude au genou|toucher alterné des talons/,
    "Allongez-vous sur le dos, genoux fléchis.",
    "Décollez légèrement les épaules en soufflant et dirigez le buste vers la cible montrée.",
    "Redescendez sans tirer sur la nuque.",
  ],
  [
    /pont latéral|pont arrière|pont sur une jambe/,
    "Placez les appuis comme sur la démonstration.",
    "Décollez le bassin pour aligner les hanches et les épaules.",
    "Gardez le bassin stable puis reposez-le doucement.",
  ],
  [
    /marche du fermier|marche avec charge/,
    "Prenez la charge et stabilisez les épaules au-dessus du bassin.",
    "Avancez à petits pas réguliers sans vous incliner sur le côté.",
    "Arrêtez-vous en équilibre avant de reposer la charge.",
  ],
  [
    /^course|départ en course|petits pas|marche sur tapis/,
    "Adoptez une posture droite et gardez le regard devant vous.",
    "Alternez les appuis en coordonnant les bras et les jambes.",
    "Gardez une foulée régulière puis ralentissez progressivement.",
  ],
  [
    /vélo|ergomètre|escalier mécanique/,
    "Réglez l’appareil à votre taille et commencez à faible résistance.",
    "Suivez le cycle de l’appareil sans vous crisper sur les poignées.",
    "Conservez une cadence régulière puis ralentissez avant de descendre.",
  ],
  [
    /arraché|épaulé|jeté/,
    "Repérez les positions de départ et de réception. Apprenez le geste à vide avec un encadrement adapté.",
    "Utilisez l’impulsion des jambes et des hanches en gardant la charge près du corps.",
    "Stabilisez la réception avant de revenir au départ.",
  ],
  [
    /^dips/,
    "Prenez appui sur les mains et gardez les épaules basses.",
    "Fléchissez les coudes pour descendre dans une amplitude confortable.",
    "Repoussez le support sans balancer les jambes.",
  ],
  [
    /tirage à la face/,
    "Réglez la poulie à hauteur du visage et prenez les extrémités de la corde.",
    "Tirez vers le visage en écartant les mains de chaque côté des tempes.",
    "Ramenez les bras devant vous en freinant le retour.",
  ],
  [
    /tirage menton/,
    "Tenez la charge devant les cuisses, poignets alignés.",
    "Guidez la charge près du corps en écartant les coudes, sans dépasser une hauteur confortable.",
    "Redescendez lentement sans basculer le buste.",
  ],
  [
    /tirage .*bras tendus|tirage bras tendus/,
    "Placez-vous face à la poulie, genoux souples et buste légèrement incliné.",
    "Ramenez les mains vers les cuisses en gardant les coudes presque tendus.",
    "Laissez les bras remonter sans creuser le dos.",
  ],
  [
    /flexion nordique inversée/,
    "À genoux sur un tapis, alignez les épaules, les hanches et les genoux.",
    "Inclinez doucement le corps vers l’arrière sans plier les hanches.",
    "Contractez les cuisses pour revenir à la verticale.",
  ],
  [
    /extension .*derrière la tête|extension derrière la tête/,
    "Stabilisez le dos sur le support et maintenez les coudes légèrement fléchis.",
    "Descendez les bras derrière la tête dans une amplitude confortable, sans creuser le dos.",
    "Ramenez les mains au-dessus de la poitrine en gardant le même angle aux coudes.",
  ],
  [
    /flexion .*poignet|extension .*poignet/,
    "Posez les avant-bras sur le support en laissant les mains libres.",
    "Mobilisez uniquement les poignets dans le sens montré.",
    "Freinez le retour sans déplacer les avant-bras.",
  ],
  [
    /relevé de (jambes|genoux)|repli des jambes|relevé oblique/,
    "Stabilisez le haut du corps et placez les jambes comme sur la démonstration.",
    "Rapprochez les cuisses du buste en soufflant, sans prendre d’élan.",
    "Redescendez les jambes sans laisser le bassin basculer vers l’avant.",
  ],
  [
    /déroulé abdominal/,
    "Placez les mains sur le support roulant, bras tendus et ventre tonique.",
    "Avancez les mains tant que le bassin reste stable et le dos neutre.",
    "Ramenez le support vers vous en gardant le contrôle du buste.",
  ],
  [
    /inclinaison latérale/,
    "Gardez le bassin fixe et le regard devant vous.",
    "Inclinez le buste sur le côté sans tourner les épaules.",
    "Revenez à la verticale puis travaillez l’autre côté.",
  ],
  [
    /extension du dos/,
    "Stabilisez le bassin sur le support montré.",
    "Redressez le buste jusqu’à aligner le dos avec les jambes, sans aller au-delà.",
    "Inclinez-vous lentement vers l’avant pour revenir au départ.",
  ],
  [
    /extension de hanche|extension des hanches/,
    "Fixez le bassin et gardez le ventre tonique.",
    "Ouvrez l’angle entre la cuisse et le tronc en contractant les fessiers.",
    "Revenez lentement sans compenser avec le bas du dos.",
  ],
  [
    /montée sur banc/,
    "Posez tout le pied sur une marche stable.",
    "Poussez sur la jambe surélevée pour monter sans prendre d’élan.",
    "Contrôlez la descente puis changez de jambe.",
  ],
  [
    /pédalage abdominal/,
    "Allongez-vous sur le dos et levez les jambes, genoux pliés.",
    "Tendez une jambe pendant que l’autre genou se rapproche du buste.",
    "Alternez les jambes sans laisser le bas du dos se creuser.",
  ],
  [
    /enroulement inversé/,
    "Gardez le haut du dos en appui et rapprochez les genoux du buste.",
    "Soufflez en enroulant le bassin pour décoller légèrement les hanches.",
    "Reposez le bassin sans lancer les jambes.",
  ],
  [
    /rotation (interne|externe)/,
    "Stabilisez le segment en appui comme sur la démonstration.",
    "Effectuez une rotation lente de l’articulation ciblée sans déplacer le buste.",
    "Revenez au point de départ avant de changer de côté.",
  ],
  [
    /étirement|posture|chien tête/,
    "Prenez la position montrée en gardant un appui stable.",
    "Augmentez doucement l’amplitude jusqu’à sentir une légère tension, sans rebond.",
    "Respirez calmement puis relâchez progressivement.",
  ],
  [
    /développé (couché|incliné|décliné|au sol)|développé serré/,
    "Calez le haut du dos contre le support et posez les pieds à plat.",
    "Descendez la charge vers la poitrine en gardant les poignets dans l’axe des avant-bras.",
    "Poussez vers le haut en soufflant, sans décoller les épaules du support.",
  ],
  [
    /soulevé de terre|inclinaison du buste/,
    "Stabilisez vos appuis et fléchissez légèrement les genoux.",
    "Reculez les hanches en inclinant le buste, dos neutre. Gardez la charge près des jambes.",
    "Poussez dans le sol et ramenez le bassin sous les épaules sans vous pencher en arrière.",
  ],
  [
    /fente|squat bulgare/,
    "Décalez les pieds en gardant un peu de largeur pour l’équilibre.",
    "Fléchissez les deux genoux en gardant le genou avant dans l’axe du pied.",
    "Poussez sur tout le pied avant pour remonter, puis changez de côté.",
  ],
  [
    /presse à cuisses|presse horizontale/,
    "Calez le bassin et le dos contre le dossier, pieds à plat sur la plateforme.",
    "Fléchissez les jambes jusqu’à la limite où votre bassin reste en appui.",
    "Repoussez la plateforme sans verrouiller les genoux.",
  ],
  [
    /squat/,
    "Placez les pieds dans la position montrée et répartissez le poids sur toute la plante.",
    "Fléchissez les hanches et les genoux ensemble, en orientant les genoux vers les orteils.",
    "Poussez dans le sol pour remonter en gardant le buste stable.",
  ],
  [
    /pompe/,
    "Placez les mains sur le support indiqué et alignez le bassin avec le buste.",
    "Fléchissez les coudes pour rapprocher la poitrine du support sans creuser le dos.",
    "Repoussez le support en remontant le corps d’un seul bloc.",
  ],
  [
    /traction horizontale|tirage horizontal|tirage (assis|penché|buste|bas|à un bras|sur banc|alterné)/,
    "Stabilisez le tronc, bras allongés et épaules basses.",
    "Ramenez les coudes vers les côtes sans prendre d’élan avec le dos.",
    "Laissez les bras se déplier lentement en contrôlant le retour.",
  ],
  [
    /traction/,
    "Saisissez la barre avec la prise montrée et stabilisez le bassin.",
    "Abaissez les épaules puis tirez les coudes vers le bas pour monter sans balancer les jambes.",
    "Redescendez lentement jusqu’à retrouver la position de départ.",
  ],
  [
    /tirage vertical|tirage nuque/,
    "Prenez la poignée au-dessus de vous et stabilisez le buste.",
    "Abaissez les épaules puis tirez en suivant la trajectoire montrée sans vous balancer.",
    "Freinez la remontée pour retrouver la position de départ.",
  ],
  [
    /flexion.*(biceps|marteau|pupitre|concentrée|zottman)|flexion (inversée|alternée|à un bras|des bras)/,
    "Gardez les poignets dans l’axe des avant-bras et fixez les coudes.",
    "Pliez les coudes pour rapprocher les mains des épaules sans élancer le buste.",
    "Dépliez lentement les bras en gardant la tension.",
  ],
  [
    /triceps|tricep|barre au front|extension .*bras vers l’arrière/,
    "Placez les bras comme sur la démonstration et stabilisez les épaules.",
    "Tendez les coudes sans déplacer le haut des bras.",
    "Laissez les coudes se fléchir lentement pour revenir au départ.",
  ],
  [
    /développé/,
    "Placez les mains à hauteur des épaules, poignets alignés et ventre tonique.",
    "Poussez dans la direction indiquée sans cambrer le dos.",
    "Revenez lentement en gardant les coudes sous les poignets.",
  ],
  [
    /écarté inversé|écarté arrière|élévation arrière/,
    "Gardez les bras devant vous, coudes légèrement fléchis.",
    "Ouvrez les bras sur les côtés sans hausser les épaules.",
    "Rapprochez lentement les mains sans relâcher la tension.",
  ],
  [
    /écarté/,
    "Gardez une légère flexion des coudes pendant tout le mouvement.",
    "Rapprochez les bras en arc de cercle devant la poitrine.",
    "Ouvrez les bras lentement dans une amplitude confortable.",
  ],
  [
    /élévation (latérale|frontale|alternée|des bras)/,
    "Stabilisez le tronc et gardez les coudes souples.",
    "Levez les bras dans la direction montrée sans hausser les épaules.",
    "Freinez la descente sans balancer le buste.",
  ],
  [
    /haussement/,
    "Gardez le cou droit et les bras allongés.",
    "Montez les épaules vers les oreilles sans les faire rouler.",
    "Marquez une courte pause puis abaissez les épaules.",
  ],
  [
    /mollet/,
    "Gardez l’avant du pied en appui sur le support.",
    "Poussez sur la pointe du pied en mobilisant la cheville.",
    "Ramenez le talon lentement sans rebond.",
  ],
  [
    /flexion (des jambes|de jambe)/,
    "Stabilisez les hanches et placez les jambes comme sur la démonstration.",
    "Pliez les genoux pour rapprocher les talons des fesses.",
    "Freinez le retour sans déplacer le bassin.",
  ],
  [
    /extension (des jambes|de jambe)/,
    "Calez le bassin et gardez les cuisses stables.",
    "Dépliez les genoux pour avancer les pieds.",
    "Repliez lentement les jambes sans laisser retomber la résistance.",
  ],
  [
    /pont fessier|relevé de bassin|poussée de hanches/,
    "Posez les pieds à plat et stabilisez le haut du dos.",
    "Poussez dans les pieds et contractez les fessiers pour soulever le bassin.",
    "Arrêtez avant de cambrer le dos puis redescendez lentement.",
  ],
  [
    /abduction des hanches à la machine/,
    "Asseyez-vous le dos contre le dossier, les coussins contre l’extérieur des cuisses.",
    "Écartez les genoux en gardant le bassin immobile et les pieds sur les supports.",
    "Rapprochez lentement les genoux sans laisser retomber les poids.",
  ],
  [
    /abduction|adduction/,
    "Gardez le bassin stable et les genoux dans l’axe des pieds.",
    "Déplacez la jambe sur le côté dans le sens indiqué par la démonstration.",
    "Revenez lentement sans basculer le buste.",
  ],
  [
    /enroulement du buste|relevé de buste|enroulement oblique/,
    "Gardez la nuque dans le prolongement du dos, sans tirer sur la tête.",
    "Soufflez en rapprochant les côtes du bassin.",
    "Déroulez le dos progressivement en inspirant.",
  ],
  [
    /planche/,
    "Installez les appuis montrés et repoussez le support.",
    "Engagez les abdominaux et les fessiers pour stabiliser le bassin.",
    "Respirez régulièrement et relâchez avant de perdre l’alignement.",
  ],
  [
    /saut|sautée/,
    "Stabilisez les appuis et fléchissez les jambes pour préparer l’impulsion.",
    "Poussez dans le sol en suivant la direction indiquée.",
    "Amortissez la réception en fléchissant les genoux et les hanches.",
  ],
  [
    /rotation du buste|rotation russe/,
    "Allongez le dos et stabilisez le bassin.",
    "Tournez le haut du corps sans donner d’élan avec les bras.",
    "Revenez au centre avant de changer de côté.",
  ],
  [
    /^tirage/,
    "Installez les appuis et la prise montrés, épaules éloignées des oreilles.",
    "Guidez les coudes vers l’arrière ou le bas selon la trajectoire indiquée.",
    "Freinez le retour des bras sans relâcher le tronc.",
  ],
  [
    /^élévation/,
    "Gardez les épaules basses et le tronc stable.",
    "Soulevez les bras dans le plan montré sans prendre d’élan.",
    "Freinez la descente jusqu’à la position de départ.",
  ],
  [
    /^extension (couchée|des bras|des deux bras|à un bras|alternée|nuque|assise|concentrée|devant)/,
    "Gardez le haut des bras stable et les poignets dans l’axe des avant-bras.",
    "Tendez les coudes dans le sens montré sans déplacer les épaules.",
    "Repliez les coudes en contrôlant la résistance.",
  ],
  [
    /^rotation|essuie-glaces/,
    "Stabilisez vos appuis avant d’amorcer la rotation.",
    "Tournez lentement dans le sens indiqué, sans forcer en fin de course.",
    "Revenez au centre en contrôlant le mouvement.",
  ],
  [
    /^flexion/,
    "Stabilisez les bras dans la position montrée et gardez les poignets droits.",
    "Pliez les coudes sans donner d’élan avec le dos.",
    "Revenez lentement en contrôlant la résistance.",
  ],
  [
    /^enroulement/,
    "Placez le bassin et les épaules comme sur la démonstration.",
    "Expirez en rapprochant les côtes du bassin, nuque relâchée.",
    "Inspirez en revenant lentement au départ.",
  ],
];

export function movementSteps(name: string): string[] {
  const key = name
    .toLowerCase()
    .replace(/^demi-flexion des genoux|^travail des quadriceps/, "squat")
    .replace(/^poussée et tirage/, "pompe")
    .replace(/^poussée vers (le bas|l’arrière)/, "extension des triceps")
    .replace(/^soulevés /, "soulevé ")
    .replace(/^presse à 45°/, "presse à cuisses")
    .replace(/^élévations /, "élévation ")
    .replace(/^extension des avant-bras/, "extension des triceps");
  const match = guides.find(([pattern]) => pattern.test(key));
  if (match) return [match[1], match[2], match[3]];
  return [
    "Observez une répétition complète et repérez les points d’appui.",
    "Reproduisez la trajectoire à faible intensité, dans une amplitude confortable.",
    "Revenez à la position de départ sans à-coup avant de recommencer.",
  ];
}
