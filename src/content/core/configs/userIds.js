export const CREATOR_USER_ID = '447170745';

export const CONTRIBUTOR_USER_IDS = [
    '127238', // Companion
    '4489102289', // v6u1
    '1337447242',
    '109176680',
    '795922138',
    '8345351117', //Zed128
    '546872490', //Kanibal02
    '48255812', //aliceenight
    '7982684834', //qborder
    '126448532', //steinann
    '1564574922', //bogdan-glitchm
    '587159802', //zoinbase
    '193520242', //tigodev1
    '2615068449', //lolct
    '10646979010', //rav4
    '9502859424', // moowi1337
    '3602693727', //nxvixz
    '422540285', //RRedshift
    '4866259395', //cam
    '650766686', // auggeeoF
    '146089324', // WoozyNate
    '2974594300', // AGENT700PRODS (im not spending 1k robux to change it, ok?)
    '476449201', //IYoLsa
    '2963377564', // radwl_radu
    '2333236354', // AandA510
    '170038374', // syra (concept artist)
    '760897332', // ceyexm
    '2830488781', //idhglua
    '390309731', // AxnxDev
    '477516666', //return_request :3
    '4632962611', //coderpixel
    '2605032407', // walway
    '3598865306', // Midga3
    '1960518316', // lobberxv :3
    '3050364170', // Eli_Cauver :3
    '315646839', // imderlord :3
    '231260921', // textuired
    '2020751790', // Orellius
    '200565345', // krampuszc
    '2239549101', // TimorousShadow
    '519742979', // BBasilio2001
    '74884', // awkward222
    '3774777796', // hhhhhhhf334
    '1388867949',
    '4975603156', // KyoMarketing
    '112558831',
    '3420105861', //zomop
    '55495469', // Inkthirsty
    '965576263', // razor7100 on discord
    '1688886479', // _de.bug | Discord
    '156361356', // attackinvxrtcl
    '1376870834', // charlie_kendle | Discord
    '1509946623', // trolovaganza | GitHub & Discord :3
];

export const TESTER_USER_IDS = [
    '1163412141', //Tino
];

export const TRANSLATOR_USER_IDS = [
    '1564574922', // bogdan-glitchm
    '10646979010', // rav4toy
    '3121706', // AuroxNova
    '48255812', //aliceenight
    '315646839', // imderlord
    '9502859424', // moowi1337
    '2239549101', // TimorousShadow
    '519742979', // BBasilio2001
    '3733653415', // kurdo3660
    '16147087', // Edward667
    '587930109', // hnguyen1910
    '11841995204', // Pheedel
    '2490953439', // xMrReks
];

export const ARTIST_USER_IDS = [
    '1337447242',
    '48255812',
    '1040942162',
    '4866259395',
];
export const RAT_BADGE_USER_ID = '477516666'; // rat
export const BLAHAJ_BADGE_USER_ID = '96786935'; // BLAHAJ
export const CAM_BADGE_USER_ID = '4866259395';
export const alice_badge_user_id = '48255812';
export const GILBERT_USER_ID = '146089324'; // WoozyNate
export const Robux = '1163412141';

export const TRUSTED_USER_IDS = new Set(
    [
        CREATOR_USER_ID,
        ...CONTRIBUTOR_USER_IDS,
        ...TESTER_USER_IDS,
        ...TRANSLATOR_USER_IDS,
        RAT_BADGE_USER_ID,
        BLAHAJ_BADGE_USER_ID,
        CAM_BADGE_USER_ID,
        alice_badge_user_id,
        GILBERT_USER_ID,
        '1996279003', // Bloodraven (stinky)
        '129425241', // sky (jailbreak tester *blushes slightly*)
    ].map((id) => String(id)),
);
