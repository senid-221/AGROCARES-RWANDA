import type {
  DetectionSkill,
  DomainKind,
  SpeciesInspectionTip,
} from "../../src/types";

export const SPECIES_INSPECTION_TIPS: SpeciesInspectionTip[] = [
  {
    speciesLabel: "Maize / Corn",
    domain: "crop",
    tipRw:
      "Fotora urufunzo rw'ikigori (funnel), amababi afite amabara maremare cyangwa imirongo y'umuhondo, n'udusimba niba duhari.",
    tipEn:
      "Photograph the center whorl/funnel for worms, long tan leaf lesions, or yellow streaks along leaf veins.",
  },
  {
    speciesLabel: "Tomato / Pepper",
    domain: "crop",
    tipRw:
      "Fotora ibibabi byombi hejuru n'inyuma (underside), uruti rwijimye, hamwe n'urubuto rwafashwe.",
    tipEn:
      "Show both upper and lower leaf surfaces, dark stem streaks, and any fruit spots in daylight.",
  },
  {
    speciesLabel: "Rice / Grain",
    domain: "crop",
    tipRw:
      "Fotora ibibabi bifite amabara ameze nk'amaso y'ifi (diamond spots) n'uruti rwo hasi hafi y'amazi.",
    tipEn:
      "Capture diamond-shaped spots on leaves and inspect the lower stem near water level.",
  },
  {
    speciesLabel: "Cassava / Potato",
    domain: "crop",
    tipRw:
      "Fotora amababi yizingiye cyangwa afite ibara ry'umuhondo n'icyatsi (mosaic), cyangwa ibibabi bihindutse umukara.",
    tipEn:
      "Show curled/mottled yellow-green leaves (mosaic) or dark water-soaked blight patches on leaf edges.",
  },
  {
    speciesLabel: "Beans / Other",
    domain: "crop",
    tipRw:
      "Fotora amababi afite amabara y'ikijuju/umukara, imiteja (pods), n'umuzi wo hasi niba igiti cyuma.",
    tipEn:
      "Show spots on leaves and pods, plus the stem base near soil if the plant is wilting.",
  },
  {
    speciesLabel: "Cattle / Cow",
    domain: "animal",
    tipRw:
      "Fotora aho ubona ibisebe ku munwa, ururimi, ibirenge (hooves), ku ruhu, cyangwa inyuma y'amatwi niba hari uburondwe.",
    tipEn:
      "Safely capture mouth/saliva signs, hooves, skin lumps, eyes, or tick clusters behind the ears.",
  },
  {
    speciesLabel: "Goat / Sheep",
    domain: "animal",
    tipRw:
      "Fotora amazuru afite ibimyira, amaso, umunwa, ibirenge byabyimbye, cyangwa uruhu rwapfuye ubwoya.",
    tipEn:
      "Show nasal or eye discharge, mouth sores, swollen hooves, or crusty/hairless skin patches.",
  },
  {
    speciesLabel: "Chicken / Poultry",
    domain: "animal",
    tipRw:
      "Fotora umutwe, amaso, urukenyerero/amaguru, amababa, hamwe n'amasazi/amabyi y'inkoko hasi.",
    tipEn:
      "Show the comb, eyes, swollen wattles, wing posture, and droppings on the coop floor.",
  },
  {
    speciesLabel: "Pig / Other",
    domain: "animal",
    tipRw:
      "Fotora amatwi n'uruhu rufite ibibara by'umutuku/ubururu, ibisebe ku ruhu, cyangwa imiterere y'amatungo aryamye.",
    tipEn:
      "Show reddened or bluish ear/belly skin patches, scabs, or posture if animals refuse to stand.",
  },
];

export const DISEASE_DETECTION_SKILLS: DetectionSkill[] = [
  {
    id: "crop-late-blight",
    domain: "crop",
    speciesLabels: ["Tomato / Pepper", "Cassava / Potato"],
    titleRw: "Kirabiranya y'Ibirayi n'Inyanya",
    titleEn: "Late Blight",
    scientificName: "Phytophthora infestans",
    severity: "urgent",
    symptomKeys: [
      "Dark Spots or Rings",
      "White or Gray Coating",
      "Wilting or Drooping",
      "Soft Stem or Root Rot",
    ],
    visualMarkersRw:
      "Amabara y'umukara cyangwa ikijuju ameze nk'ayatose ku mpera z'ibibabi, hamwe n'urubura rwera inyuma y'ikibabi iyo hari ubukonje.",
    visualMarkersEn:
      "Dark water-soaked brown-black patches on leaf edges and stems, often with pale white mold underneath in humid weather.",
    immediateActions: [
      "Kuraho vuba ibibabi n'amashami byanduye cyane ubitwike cyangwa ubitabe kure y'umurima. / Carefully remove heavily infected leaves and bury or burn them away from the field.",
      "Irinda kuvomerera hejuru y'ibibabi nimugoroba kugira ngo ubuhehere budakwirakwiza indwara. / Avoid overhead watering in the evening so leaves stay dry.",
    ],
    medicineAndTreatment: [
      "Koresha imiti irwanya imiyege irimo umuringa cyangwa Mancozeb nk'uko abahanga mu buhinzi babiteganya; baza umucuruzi w'imiti cyangwa Agronome igipimo nyacyo. / Apply a copper-based fungicide or Mancozeb as labeled; confirm exact mixing dosage with your agro-vet dealer or extension officer.",
    ],
    isolationAndPrevention: [
      "Ntugakore ku bindi bihingwa bizima nyuma yo gukora ku birwaye udakarabye intoki n'ibikoresho. / Wash hands and tools after touching sick plants before handling healthy rows.",
      "Sigira ibihingwa umwanya uhagije kugira ngo umuyaga utambuke neza. / Space plants properly and prune lower leaves to improve airflow.",
    ],
    whenToSeekHelp:
      "Hamagara Agronome w'umurenge niba indwara ikwirakwira mu murima wose mu minsi ibiri cyangwa itatu. / Call your local extension agronomist immediately if blight spreads across the plot within 2 to 3 days.",
  },
  {
    id: "crop-fall-armyworm",
    domain: "crop",
    speciesLabels: ["Maize / Corn"],
    titleRw: "Nkongwa Idasanzwe y'Ibigori",
    titleEn: "Fall Armyworm",
    scientificName: "Spodoptera frugiperda",
    severity: "moderate",
    symptomKeys: ["Chewed Leaves or Holes", "Yellowing Leaves"],
    visualMarkersRw:
      "Imyenge minini ku mababi y'ibigori, imyanda imeze nk'ifu ry'inkwi mu rwego rwo hagati (whorl), n'inyoronyo ifite ikimenyetso cya Y ku mutwe.",
    visualMarkersEn:
      "Ragged window-pane holes in maize leaves, sawdust-like frass inside the central whorl, and caterpillars with an inverted Y mark on the head.",
    immediateActions: [
      "Sura umurima mu gitondo kare cyangwa nimugoroba utore inyoronyo mu rwego rw'ibigori uzice. / Inspect plants early morning or late afternoon and hand-crush visible larvae inside the whorl.",
      "Shyira ivu rivanze n'umucanga mwiza cyangwa itaka ryumye mu mutwe w'igigori ukiri muto. / Apply clean dry wood ash or fine soil/sand directly into young whorls where worms feed.",
    ],
    medicineAndTreatment: [
      "Niba ibigori byinshi byafashwe, koresha umuti wa Neem cyangwa umuti wemewe w'ibinyabuzima (Emamectin benzoate cyangwa Bt) ubajije Agronome igipimo. / For heavy infestation, use neem oil or an approved larvicide (such as Bt or emamectin benzoate) after verifying dosage with an agro-dealer.",
    ],
    isolationAndPrevention: [
      "Tera ibigori hakiri kare mu ntangiriro y'imvura kandi ubivange n'ibishyimbo cyangwa Desmodium. / Plant early at the onset of rains and intercrop maize with beans or desmodium to deter moths.",
    ],
    whenToSeekHelp:
      "Baza Agronome niba ibigori birenga mirongo ibiri ku ijana byangiritse imitwe. / Contact an agronomist if more than 20% of maize whorls show fresh damage.",
  },
  {
    id: "crop-maize-blight-streak",
    domain: "crop",
    speciesLabels: ["Maize / Corn"],
    titleRw: "Indwara y'Imirongo y'Umuhondo cyangwa Amabara ku Kigori",
    titleEn: "Maize Streak Virus & Leaf Blight",
    scientificName: "Maize streak mastrevirus / Exserohilum turcicum",
    severity: "moderate",
    symptomKeys: [
      "Yellowing Leaves",
      "Dark Spots or Rings",
      "Wilting or Drooping",
    ],
    visualMarkersRw:
      "Imirongo myinshi y'umuhondo ikurikira imitsi y'ikibabi cyangwa amabara maremare ya shokora ameze nk'isigara ku kibabi.",
    visualMarkersEn:
      "Continuous broken yellow-white streaks along leaf veins (virus) or long cigar-shaped gray-green lesions (Northern leaf blight).",
    immediateActions: [
      "Randura ibigori bikiri bito bifite imirongo ikomeye y'umuhondo kugira ngo udusimba tudakwirakwiza virusi. / Uproot severely stunted, streaked young seedlings to stop leafhoppers spreading virus.",
      "Kura ibyatsi bibi mu murima no ku nkengero kuko bicumbikira udusimba. / Weed field borders cleanly to remove insect vectors.",
    ],
    medicineAndTreatment: [
      "Virusi ntigira umuti uyivura nyuma yo kwandura; ku mabara y'imiyege, koresha umuti w'imiyege cyangwa imbuto zihanganira indwara mu gihembwe gitaha ubajije Agronome. / Viral infections cannot be cured once established; for fungal cigar lesions, consult an agro-dealer on approved fungicides and plant resistant seed next season.",
    ],
    isolationAndPrevention: [
      "Koresha imbuto zatoranyijwe neza kandi usimburanye ibihingwa buri gihembwe. / Use certified resistant varieties and practice crop rotation.",
    ],
    whenToSeekHelp:
      "Menyesha Agronome niba ibigori byinshi byuma cyangwa bidakura neza nubwo hari ifumbire n'amazi. / Consult an agronomist if large patches remain stunted despite adequate water and fertilizer.",
  },
  {
    id: "crop-cassava-mosaic",
    domain: "crop",
    speciesLabels: ["Cassava / Potato"],
    titleRw: "Kabore y'Imyumbati",
    titleEn: "Cassava Mosaic Disease",
    scientificName: "Cassava mosaic begomovirus",
    severity: "moderate",
    symptomKeys: ["Yellowing Leaves", "Wilting or Drooping"],
    visualMarkersRw:
      "Amababi y'imyumbati yizingiye, mato cyane kandi afite amabara avanze y'umuhondo n'icyatsi kidafututse.",
    visualMarkersEn:
      "Distorted, twisted cassava leaves with patchy yellow-green mosaic mottling and reduced leaf size.",
    immediateActions: [
      "Randura imibyare y'imyumbati yafashwe ikiri mito usimbuze imbuto nzima. / Rogue out severely infected young cassava plants and replace with clean disease-free cuttings.",
      "Ntugakoreshe imibyare yavuye ku biti birwaye mu gutera ubutaha. / Never take stem cuttings for replanting from any plant showing mottled or curled leaves.",
    ],
    medicineAndTreatment: [
      "Imiti ntikiza virusi mu giti cyamaze kwandura; urwanya isazi y'umweru (whiteflies) ukoresheje amavuta ya Neem cyangwa umuti wemewe niba ziri nyinshi. / No chemical cures the virus in infected stems; manage heavy whitefly vectors with neem oil or extension-approved vector control.",
    ],
    isolationAndPrevention: [
      "Tera imibyare y'imyumbati yemewe n'ikigo cy'ubuhinzi (RAB) yihanganira Kabore. / Source certified mosaic-resistant cassava cuttings for future planting.",
    ],
    whenToSeekHelp:
      "Baza Agronome w'umurenge aho wakura imibyare myiza yihanganira Kabore. / Ask your local agronomist where to obtain clean mosaic-tolerant cassava planting material.",
  },
  {
    id: "crop-bean-anthracnose-rot",
    domain: "crop",
    speciesLabels: ["Beans / Other"],
    titleRw: "Indwara y'Amabara n'Ukubora kw'Ibishyimbo",
    titleEn: "Bean Anthracnose & Root Rot",
    scientificName: "Colletotrichum lindemuthianum / Fusarium spp.",
    severity: "moderate",
    symptomKeys: [
      "Dark Spots or Rings",
      "Soft Stem or Root Rot",
      "Wilting or Drooping",
      "Yellowing Leaves",
    ],
    visualMarkersRw:
      "Amabara yijimye afite umuzenguruko w'umutuku ku miteja n'inyuma ku mitsi y'amababi, cyangwa uruti rwo hasi rworoshye rwabaye ikijuju.",
    visualMarkersEn:
      "Sunken dark brown/black lesions with reddish borders on bean pods and leaf veins, or soft rotted collar at soil level.",
    immediateActions: [
      "Irinda kwinjira mu murima w'ibishyimbo igihe amababi atose n'ikime cyangwa imvura kugira ngo udakwirakwiza imiyege. / Avoid walking through or weeding wet bean fields so fungal spores do not spread plant-to-plant.",
      "Kuraho ibiti byaboze imizi ufungure imiyoboro y'amazi niba amazi areka mu murima. / Remove rotted plants and improve soil drainage if water puddles around stems.",
    ],
    medicineAndTreatment: [
      "Koresha umuti w'imiyege nka Copper oxychloride cyangwa Carbendazim hakiri kare ubajije umucuruzi w'imiti igipimo cyiza. / Apply an agro-dealer-approved fungicide (such as copper oxychloride) early, verifying exact dosage on the label.",
    ],
    isolationAndPrevention: [
      "Ntugatore imbuto zo gutera zivuye ku miteja yagaragaje amabara kandi usimburanye ibishyimbo n'ibigori. / Never save seed from spotted pods; rotate beans with cereals like maize or sorghum.",
    ],
    whenToSeekHelp:
      "Ganira na Agronome niba ibishyimbo byinshi byuma bikiri mu gihe cyo kuraba cyangwa gutanga imiteja. / Consult an agronomist if widespread wilting occurs before flowering or pod fill.",
  },
  {
    id: "crop-rice-blast",
    domain: "crop",
    speciesLabels: ["Rice / Grain"],
    titleRw: "Indwara y'Amabara y'Umuceri",
    titleEn: "Rice Blast & Leaf Spot",
    scientificName: "Magnaporthe oryzae",
    severity: "moderate",
    symptomKeys: [
      "Dark Spots or Rings",
      "Yellowing Leaves",
      "Wilting or Drooping",
    ],
    visualMarkersRw:
      "Amabara afite ishusho ya mpande enye cyangwa amaso, hagati ari ikijuju imbere hakazengurukwa n'umukara cyangwa umuhondo.",
    visualMarkersEn:
      "Spindle or diamond-shaped spots with gray centers and dark brown margins on rice leaves or panicle necks.",
    immediateActions: [
      "Genzura igipimo cy'amazi mu murima w'umuceri kandi wirinde gukoresha ifumbire nyinshi cyane ya Azote (Urea) icyarimwe. / Maintain steady water depth and avoid excessive nitrogen (urea) top-dressing which worsens blast.",
    ],
    medicineAndTreatment: [
      "Baza Agronome w'ikibaya cy'umuceri umuti wemewe w'imiyege (nka Tricyclazole cyangwa Azoxystrobin) niba amabara ari ku mutwe w'umuceri. / Consult your cooperative agronomist on approved rice fungicides if neck or panicle blast appears.",
    ],
    isolationAndPrevention: [
      "Sukura ibyatsi byo ku migende kandi utere imbuto z'umuceri zihanganira indwara. / Keep bunds free of weed hosts and plant blast-tolerant varieties.",
    ],
    whenToSeekHelp:
      "Hamagara Agronome w'ikibaya niba imitwe y'umuceri ivunika cyangwa yuma itarera. / Alert your irrigation cooperative agronomist immediately if panicle necks turn dark and break.",
  },
  {
    id: "animal-fmd",
    domain: "animal",
    speciesLabels: ["Cattle / Cow", "Goat / Sheep", "Pig / Other"],
    titleRw: "Uburenge bw'Amatungo",
    titleEn: "Foot-and-Mouth Disease (FMD)",
    scientificName: "Aphthovirus (Notifiable Disease)",
    severity: "urgent",
    symptomKeys: [
      "Limping or Swollen Feet",
      "Skin Sores or Lumps",
      "Not Eating or Drinking",
      "Fever or Weakness",
    ],
    visualMarkersRw:
      "Udushashi cyangwa ibisebe mu kanwa, ku rurimi no ku miminwa, amatenda menshi atemba mu kanwa, hamwe n'ibisebe hagati y'inzara bitera gucumbagira.",
    visualMarkersEn:
      "Fluid-filled blisters or raw sores on gums, tongue, snout, or between hooves, heavy ropy drooling, fever, and severe lameness.",
    immediateActions: [
      "Shyira itungo ryagaragaje ibi bimenyetso ukwa ryo ako kanya, uhagarike kurikura cyangwa kwinjiza andi matungo mu kiraro. / Immediately isolate the sick animal and halt all animal movement in or out of your farm.",
      "Ha itungo ibyokurya byoroshye n'amazi meza hafi kugira ngo ritagira umwuma. / Provide soft feed and clean water within easy reach.",
    ],
    medicineAndTreatment: [
      "Ntugakoreshe imiti yawe utabanje kubonana na Veterineri; akenshi hakoreshwa imiti yoza ibisebe yoroshye (nka Potassium permanganate cyangwa amazi y'umunyu) n'imiti igabanya ububabare yandikwa na muganga. / Do not self-medicate without a vet; gentle antiseptic hoof/mouth washes and vet-prescribed anti-inflammatories support recovery while preventing secondary infection.",
    ],
    isolationAndPrevention: [
      "Karaba intoki, inkweto n'ibyuma ukoresheje umuti wica udukoko kandi wirinde gusura ibiraro by'abaturanyi. / Disinfect boots, clothing, and equipment; avoid visiting neighboring farms until cleared.",
    ],
    whenToSeekHelp:
      "BYIHUTIRWA: Hamagara Muganga w'amatungo (Veterineri w'umurenge cyangwa RAB) ako kanya kuko Uburenge bwandura vuba cyane. / URGENT: Report immediately to your sector Veterinarian or animal health authority because FMD is highly contagious.",
  },
  {
    id: "animal-east-coast-fever",
    domain: "animal",
    speciesLabels: ["Cattle / Cow"],
    titleRw: "Ikibagarira cy'Inka",
    titleEn: "East Coast Fever (ECF)",
    scientificName: "Theileria parva (Tick-borne)",
    severity: "urgent",
    symptomKeys: [
      "Fever or Weakness",
      "Not Eating or Drinking",
      "Coughing or Fast Breath",
      "Diarrhea or Bloating",
    ],
    visualMarkersRw:
      "Umuriro mwinshi cyane, inturugunyu zabyimbye munsi y'amatwi (lymph nodes), amaso atukura cyangwa arira, guhumeka nabi n'uburondwe ku ruhu.",
    visualMarkersEn:
      "High fever, visibly swollen lymph nodes below the ears and shoulders, watery eyes, labored breathing, weakness, and brown ear ticks.",
    immediateActions: [
      "Shyira inka mu gicucu cyiza uyishakire amazi meza kandi wirinde kuyirukansa cyangwa kuyikoresha imirimo. / Move the cow into cool shade, offer clean water, and keep it calm without stress.",
      "Reba munsi y'amatwi no mu gice cy'inda niba hari uburondwe kandi upime umuriro niba bishoboka. / Check under the ears and tail base for ticks and note breathing difficulty for the vet.",
    ],
    medicineAndTreatment: [
      "Ikibagarira kivurwa hakiri kare na Veterineri akoresheje umuti wihariye nka Buparvaquone (hamwe n'imiti irwanya umuriro). Baza Veterineri ako kanya ataraba nabi. / Requires urgent veterinary treatment with specific antiprotozoal therapy (such as buparvaquone) and supportive care prescribed by a licensed vet.",
    ],
    isolationAndPrevention: [
      "Oza amatungo umuti wica uburondwe (acaricide) buri gihe nk'uko byateganijwe kandi ukingize inka. / Dip or spray cattle consistently on schedule against ticks and consult your vet on ECF vaccination.",
    ],
    whenToSeekHelp:
      "BYIHUTIRWA: Hamagara Veterineri uyu munsi; Ikibagarira gishobora kwica inka mu minsi mike itavuwe hakiri kare. / URGENT: Call a veterinarian today; delayed ECF treatment rapidly becomes fatal.",
  },
  {
    id: "animal-lumpy-skin",
    domain: "animal",
    speciesLabels: ["Cattle / Cow"],
    titleRw: "Indwara y'Utubyimba ku Ruhu rw'Inka",
    titleEn: "Lumpy Skin Disease (LSD)",
    scientificName: "Capripoxvirus",
    severity: "urgent",
    symptomKeys: [
      "Skin Sores or Lumps",
      "Fever or Weakness",
      "Not Eating or Drinking",
    ],
    visualMarkersRw:
      "Utubyimba twinshi dukomeye ku ruhu hose (ku mutwe, ijosi n'ibibero), umuriro n'igabanuka ry'amata.",
    visualMarkersEn:
      "Firm round nodules/lumps across the skin, neck, and legs that may scab or ulcerate, accompanied by fever and sharp milk drop.",
    immediateActions: [
      "Tandukanya inka irwaye n'izindi kandi uyirinde isazi n'imibu zikwirakwiza indwara. / Isolate the affected animal and protect it from biting flies and mosquitoes.",
    ],
    medicineAndTreatment: [
      "Baza Veterineri imiti irinda kwandura ibisebe (antibiotics) n'imiti igabanya umuriro hamwe no koza ibisebe byamenetse. / Consult a veterinarian for anti-inflammatory relief, antiseptic wound care, and antibiotics if secondary skin infection occurs.",
    ],
    isolationAndPrevention: [
      "Koresha urukingo rwa Lumpy Skin ku matungo asigaye kandi ugabanye isazi mu kiraro. / Vaccinate healthy herd mates through your veterinary officer and control biting insects.",
    ],
    whenToSeekHelp:
      "Hamagara Veterineri vuba kugira ngo akingire izindi nka kandi avure ibisebe. / Call a vet promptly to confirm diagnosis, treat lesions, and ring-vaccinate nearby cattle.",
  },
  {
    id: "animal-ppr-ccpp",
    domain: "animal",
    speciesLabels: ["Goat / Sheep"],
    titleRw: "Ubushita cyangwa Umusonga w'Ihene n'Intama",
    titleEn: "PPR or Goat Pneumonia (CCPP)",
    scientificName: "Morbillivirus / Mycoplasma",
    severity: "urgent",
    symptomKeys: [
      "Coughing or Fast Breath",
      "Diarrhea or Bloating",
      "Fever or Weakness",
      "Not Eating or Drinking",
    ],
    visualMarkersRw:
      "Ibimyira byinshi mu mazuru, amaso arira cyane, ibisebe mu kanwa, inkorora ikomeye cyangwa guhiswa cyane (diarrhea).",
    visualMarkersEn:
      "Thick nasal/eye discharge, mouth crusting/sores, rapid painful coughing, high fever, and severe watery diarrhea.",
    immediateActions: [
      "Shyira ihene cyangwa intama irwaye ahantu hashyushye hatari umuyaga mwinshi kandi uyitandukanye n'izindi. / Isolate sick goats/sheep in a dry, draft-free pen immediately.",
      "Ha itungo amazi afite umunyu n'isukari (ORS) niba rihiswa kugira ngo ridashiramo amazi. / Give oral rehydration solution (clean water with salt/sugar or vet electrolytes) if scouring.",
    ],
    medicineAndTreatment: [
      "Veterineri asuzuma niba ari umusonga wa CCPP utegereje antibiotic (nka Tylosin cyangwa Oxytetracycline) cyangwa PPR ikenera ubufasha bw'amazi n'imiti irinda ubwandu. / A veterinarian must examine breathing and mouth signs to prescribe proper antibiotics for pneumonia or supportive care for PPR.",
    ],
    isolationAndPrevention: [
      "Kingiza ihene n'intama buri mwaka kandi usukure ikiraro kenshi. / Keep annual vaccinations up to date and clean/dry bedding regularly.",
    ],
    whenToSeekHelp:
      "BYIHUTIRWA: Hamagara Veterineri ako kanya niba ihene nyinshi zikorora cyangwa zihiswa icyarimwe. / URGENT: Contact a vet immediately when multiple goats/sheep show fever, cough, or diarrhea.",
  },
  {
    id: "animal-newcastle-poultry",
    domain: "animal",
    speciesLabels: ["Chicken / Poultry"],
    titleRw: "Ikiziga cy'Inkoko cyangwa Umusonga w'Inkoko",
    titleEn: "Newcastle Disease & Poultry Respiratory Illness",
    scientificName: "Avian orthoavulavirus 1",
    severity: "urgent",
    symptomKeys: [
      "Coughing or Fast Breath",
      "Diarrhea or Bloating",
      "Fever or Weakness",
      "Not Eating or Drinking",
    ],
    visualMarkersRw:
      "Inkoko ihina ijosi cyangwa ikananirwa kugenda, amabyi y'icyatsi cyangwa yera ameze nk'amazi, guhumeka ikora mu kanwa, no kubyimba mu maso.",
    visualMarkersEn:
      "Twisted neck or drooping wings, greenish watery diarrhea, gasping with open beak, swollen eyes, and sudden flock deaths.",
    immediateActions: [
      "Tandukanya inkoko zirwaye ako kanya kandi utwikire cyangwa utabe izapfuye kure y'ikiraro. / Separate sick birds immediately and safely bury or burn dead birds away from the flock.",
      "Sukura ibikoresho byo kunyweramo n'ibiraro ukoresheje umuti wica udukoko. / Disinfect waterers, feeders, and coop entrances right away.",
    ],
    medicineAndTreatment: [
      "Nta muti ukiza virusi ya Newcastle; ha inkoko zizima amazi arimo vitamin n'ubuvuzi bwanditswe na Veterineri niba ari indwara ya bagiteri cyangwa coccidiosis. / Viral Newcastle has no direct cure; consult a vet immediately to rule out bacterial respiratory disease or coccidiosis and give vitamins/electrolytes.",
    ],
    isolationAndPrevention: [
      "Kingiza inkoko zizima zose mu gihe gikwiye kandi ntukinjize inkoko nshya utabanje kuzishyira ukwa zo iminsi cumi n'ine. / Follow routine poultry vaccination schedules and quarantine new birds for 14 days.",
    ],
    whenToSeekHelp:
      "BYIHUTIRWA: Menyesha Veterineri ako kanya niba inkoko zipfa vuba cyangwa zikazungera amajosi. / URGENT: Notify a veterinarian right away if birds show twisted necks or sudden deaths.",
  },
  {
    id: "animal-asf-swine",
    domain: "animal",
    speciesLabels: ["Pig / Other"],
    titleRw: "Muryamo w'Ingurube cyangwa Ibibara ku Ruhu",
    titleEn: "African Swine Fever & Swine Erysipelas",
    scientificName: "Asfivirus / Erysipelothrix",
    severity: "urgent",
    symptomKeys: [
      "Fever or Weakness",
      "Skin Sores or Lumps",
      "Not Eating or Drinking",
      "Diarrhea or Bloating",
    ],
    visualMarkersRw:
      "Umuriro ukabije, amabara y'umutuku cyangwa ubururu ku matwi, inda n'amaguru, ingurube zegerana ziryamye zinaniwe kurya.",
    visualMarkersEn:
      "High fever, red or purplish-blue patches on ears, belly, and legs, huddling together, loss of appetite, and vomiting or bloody diarrhea.",
    immediateActions: [
      "Fungirana ingurube mu kiraro, ntuzigurishe cyangwa ngo uzijyane ahandi hantu na hamwe. / Lock down pen access immediately; do not sell, move, or slaughter sick pigs for meat.",
      "Ntugakoreshe ibisigazwa by'ibiryo birimo inyama zitahiye neza mu kugaburira ingurube. / Stop feeding untreated kitchen swill containing meat scraps.",
    ],
    medicineAndTreatment: [
      "Muryamo w'ingurube nta muti cyangwa urukingo ugira; ariko indwara ya Erysipelas isa na yo ivurwa na antibiotic na Veterineri. Veterineri agomba gusuzuma vuba. / African Swine Fever has no cure or vaccine, whereas similar bacterial erysipelas responds to vet-prescribed penicillin; a vet must examine urgently.",
    ],
    isolationAndPrevention: [
      "Shyira umuti wica udukoko ku muryango w'ikiraro (footbath) kandi ntukemerere abantu bava mu bindi biraro kwinjira. / Use a disinfectant footbath at pen entry and restrict visitors from other pig farms.",
    ],
    whenToSeekHelp:
      "BYIHUTIRWA: Hamagara Veterineri w'umurenge ako kanya ingurube igaragaje umuriro n'amatwi atukura. / URGENT: Call your sector Veterinarian immediately if pigs develop high fever and red/blue ears.",
  },
  {
    id: "animal-parasites-mange",
    domain: "animal",
    speciesLabels: ["Cattle / Cow", "Goat / Sheep", "Pig / Other"],
    titleRw: "Inzoka zo mu Nda cyangwa Ubuheri bw'Uruhu",
    titleEn: "Internal Worms or Skin Mange",
    scientificName: "Helminths / Sarcoptes scabiei",
    severity: "moderate",
    symptomKeys: [
      "Diarrhea or Bloating",
      "Skin Sores or Lumps",
      "Not Eating or Drinking",
    ],
    visualMarkersRw:
      "Uruhu rukanyaraye ruvaho ubwoya cyane ku maso n'amatwi, cyangwa kunanuka, gupfuka ubwoya no guhiswa bidafite umuriro ukabije.",
    visualMarkersEn:
      "Dry crusty skin patches with hair loss and scratching (mange), or weight loss, pale gums, bottle jaw, and loose stool (worms).",
    immediateActions: [
      "Shyira itungo ahantu hasukuye, urihe amazi meza n'ibyokurya bifite intungamubiri zihagije. / Keep housing dry and clean, and provide clean water and nutritious feed.",
    ],
    medicineAndTreatment: [
      "Koresha umuti w'inzoka wemewe (nka Albendazole cyangwa Ivermectin ku buheri n'inzoka) nyuma yo gupimisha ibiro na Veterineri cyangwa umucuruzi w'imiti y'amatungo. / Use a weight-adjusted dewormer or antiparasitic (such as albendazole or ivermectin) after verifying dosage and milk/meat withdrawal periods with a vet.",
    ],
    isolationAndPrevention: [
      "Ha amatungo imiti y'inzoka mu gihe cyagenwe kandi uhinduranye urwuri cyangwa usukure ikiraro. / Follow regular deworming schedules and keep bedding dry and clean.",
    ],
    whenToSeekHelp:
      "Baza Veterineri niba itungo ryagize umwuma, rinanirwa guhagarara, cyangwa ibimenyetso bikomeje nyuma yo gutanga umuti. / Call a vet if the animal is too weak to stand, dehydrated, or fails to improve after deworming.",
  },
];

export function getInspectionGuidance(
  domain: DomainKind,
  subjectType: string
): SpeciesInspectionTip | null {
  return (
    SPECIES_INSPECTION_TIPS.find(
      (item) => item.domain === domain && item.speciesLabel === subjectType
    ) ||
    SPECIES_INSPECTION_TIPS.find((item) => item.domain === domain) ||
    null
  );
}

export function getDetectionSkills(
  domain?: DomainKind,
  subjectType?: string
): DetectionSkill[] {
  return DISEASE_DETECTION_SKILLS.filter((skill) => {
    if (domain && skill.domain !== domain) return false;
    if (subjectType && !skill.speciesLabels.includes(subjectType)) return false;
    return true;
  });
}

export function matchDetectionSkills(
  domain: DomainKind,
  subjectType: string,
  symptoms: string[]
): DetectionSkill[] {
  const candidates = getDetectionSkills(domain, subjectType);
  const pool = candidates.length > 0 ? candidates : getDetectionSkills(domain);

  if (!symptoms || symptoms.length === 0) {
    return pool.slice(0, 3);
  }

  return [...pool]
    .map((skill) => {
      const score = symptoms.reduce(
        (acc, sym) => (skill.symptomKeys.includes(sym) ? acc + 1 : acc),
        0
      );
      return { skill, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.skill);
}

export function buildSkillPromptContext(
  domain: DomainKind,
  subjectType: string,
  symptoms: string[]
): string {
  const matched = matchDetectionSkills(domain, subjectType, symptoms);
  if (matched.length === 0) return "";

  const lines = matched.map(
    (s) =>
      `- ${s.titleRw} / ${s.titleEn} (${s.scientificName}, severity=${s.severity}): Visual clues: ${s.visualMarkersEn}. Symptoms: ${s.symptomKeys.join(", ")}.`
  );

  return [
    `Regional Clinical Detection Skills for ${subjectType} (${domain}):`,
    ...lines,
    "Compare the image and reported symptoms carefully against these regional differentials (while staying open to any other condition clearly visible in the photo).",
  ].join("\n");
}
