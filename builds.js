// The words, the parts and the stage directions for the build. The engine in app.js only reads this file.
// Lengths are millimetres. Models stand on z = 0 with z up.
// A stop: cam = where we look from (degrees), focus = the parts in the light while the rest fades back,
// move(id, middle) = how far a part travels from its place, v = the state of moving parts, dims = dimensions drawn on the model.

const up = z => Math.sign(z), around = { a: 90, b: 210, c: 330 };
const outward = (id, k) => { const a = around[id[6]] * Math.PI / 180; return [Math.cos(a) * k, Math.sin(a) * k] };

export const ORDER = ['turbine'];
export const BUILDS = {
  /* ------------------------------------------------------------------ */
  turbine: {
    model: 'vawt', pick: 'A rotor made to start in light wind.', name: 'Wind turbine', tag: 'Built and bench tested',
    word: 'VAWT', paper: '#0b1b33', lit: '#2c5280', ink: '#ffffff', soft: '#ccd9e9', accent: '#f1f6fc', on: '#0b1b33', hot: '#5aa9e6', studio: 'dusk',
    label: '3D model of the wind turbine rotor',
    hero: {
      title: 'I design machines, down to the last part.', text: "I led the team that built this vertical-axis wind turbine (VAWT), drew it in Fusion 360 and did the design calculations. It runs on wind, not sunlight, so it can turn after dark.",
      cam: { yaw: -72, pitch: 7, fill: 1.12, fov: 34 }, v: { spin: 1, wind: 1 }
    },
    parts: [
      [/^shaft/, 'Main shaft', 'Steel tube, 33 mm across, 3 mm wall, 2 m long', 'shaft'],
      [/^hub/, 'Hub', '3D-printed PETG with a 33.4 mm bore, one of two', 'hubs'],
      [/^struts/, 'Strut', 'Stainless steel tube, 1/2 in across, one of six', 'hubs'],
      [/^core_disc/, 'Core disc', 'Joins the drum to the hub', 'core'],
      [/^end_plate/, 'End plate', 'Steel sheet, 660 mm across, one of three', 'core'],
      [/^stage/, 'Drum bucket', 'Galvanized sheet, 0.5 mm thick, one of four', 'core'],
      [/^blade_.\.(short|long)\[/, 'Blade piece', '3D-printed PETG, eight per blade', 'pieces'],
      [/^blade_.\.rib/, 'Blade rib', 'Solid print where a strut meets the blade', 'pieces'],
      [/^blade_.\.spar/, 'Blade spar', 'Chrome steel pipe, 3/4 in across', 'pieces'],
      [/^blade_.\.second_tube/, 'Second tube', 'Stainless steel, 1/2 in across', 'pieces'],
      [/dowel/, 'Dowel', 'Lines up two blade pieces before gluing', 'pieces']
    ],
    stops: [
      {
        id: 'wind', name: 'Light wind', lead: 'The wind chose the shape of this machine.',
        how: 'Weather records beside our site averaged 2.96 m/s over 101 days, which is a gentle breeze. We stood the rotor upright because it then takes wind from any side, with nothing needed to turn it to face the wind.',
        more: 'Power in the wind follows the cube of its speed, so a small drop costs a lot. At 2.96 m/s, only 31.4 W passes through the whole rotor.',
        specs: [['Swept area', '2.05 m²'], ['Turning speed, calculated', '64 rpm']],
        cam: { yaw: -90, pitch: 5, fill: .93 }, v: { spin: 1, wind: 1 },
        dims: [{ a: [-660, 0, 321], b: [660, 0, 321], off: [0, 0, -210], t: '1,320' }, { a: [660, 0, 321], b: [660, 0, 1871], off: [170, 0, 0], t: '1,550' }]
      },
      {
        id: 'core', name: 'Drum core', lead: 'A drum in the middle gets it moving.', part: 'Look inside the drum',
        how: "Slim blades are efficient, but they often can't start by themselves in light wind. The drum catches wind like a cup and pushes first. Its two stages sit 90° apart, because published tests show that stacked stages can start from any angle.",
        more: 'My teammates built this part. One lower bucket was first welded 180° from its partner, so they cut the weld and turned it to 90°.',
        choice: [['0.3 mm sheet', 'Too floppy, and hard to weld'], ['0.5 mm galvanized sheet', 'Stiff enough, and it resists rust']],
        cam: { yaw: -58, pitch: 12, fill: .98 }, focus: /^(stage|end_plate|core_disc)/, xray: true, v: {},
        move: (id, m) => /^blade/.test(id) ? [...outward(id, 900), 0] : /^(strut|hub)/.test(id) ? [0, 0, up(m[2] - 1096) * 760] : /^stage|^end_plate|^core_disc/.test(id) ? [0, 0, (m[2] - 1096) * .3] : null,
        dims: [{ on: /^end_plate\[2/, a: [-330, 0, 1535], b: [330, 0, 1535], off: [0, 0, 120], t: '660' }]
      },
      {
        id: 'ratio', name: 'The 0.45 ratio', lead: 'How big should the starter be?',
        how: 'A bigger drum starts more easily, but it steals power once the rotor is turning. I compared the options in a published simulation study and set the drum at 0.45 of the rotor radius, so starting came first.',
        more: 'The study is Irawan et al. (2023). It gave me the power coefficient of 0.20 that I used in every later calculation.',
        choice: [['Small drum, 0.1 to 0.2', 'More power, but weak at starting'], ['Large drum, 0.45', 'Starts more easily in light wind']],
        cam: { yaw: -90, pitch: 88, fill: .92 }, focus: /^(stage|blade|shaft)/, closer: /^stage/, frame: /^(stage|blade)/, xray: true, v: {},
        move: (id, m) => /^(strut|hub)/.test(id) ? [0, 0, -300] : null,
        dims: [{ a: [0, 0, 1880], b: [-300, 0, 1880], off: [0, -420, 0], t: '300' }, { a: [0, 0, 1880], b: [0, 660, 1880], off: [420, 0, 0], t: '660' }]
      },
      {
        id: 'profile', name: 'Blade profile', lead: 'The same on both sides, so any wind works.',
        how: 'I picked the NACA 0018, a symmetric wing shape. In a published comparison it did best over most of the speed range for a rotor like this. Three blades turn more smoothly than two.',
        more: 'The blade is 18% as thick as it is wide. That leaves just enough room inside for a 3/4 in steel pipe.',
        choice: [['PLA plastic', 'Softens sooner in the heat'], ['PETG plastic', 'Holds its shape better outdoors']],
        cam: { yaw: -62, pitch: 27, fill: 1 }, focus: /^blade_a/, frame: /^blade_a\.(short\[3|long_dowel\[3)/, xray: true, v: {},
        move: (id, m) => /^blade_a/.test(id) ? [0, 0, /short\[3/.test(id) ? 260 : 0] : /^blade/.test(id) ? null : null,
        dims: [{ on: /^blade_a\.short\[3/, a: [-62, 660, 1871], b: [87, 660, 1871], off: [0, -62, 0], t: '150' }, { on: /^blade_a\.short\[3/, a: [87, 660, 1717], b: [87, 660, 1871], off: [42, 0, 0], t: '154' }]
      },
      {
        id: 'pieces', name: 'Eight pieces', lead: 'The blade was longer than the printer, so I cut it up.',
        how: "A 1.55 m blade doesn't fit on a desktop 3D printer. I split each one into eight pieces and two solid ribs. A steel pipe and a second tube run right through, so no piece can twist, and dowels line up every joint for the glue.",
        more: 'Some prints failed when the filament tangled, and we printed those again. Each finished blade weighs about 2.6 kg before the tubes, glue and paint.',
        specs: [['Pieces per blade', '8, plus 2 ribs'], ['Weight per blade', 'About 2.6 kg']],
        cam: { yaw: 58, pitch: 12, fill: 1.5 }, focus: /^blade_a/, frame: /^blade_a\.(short|long\[|rib)/, xray: true, v: {},
        move: (id, m) => /^blade_a/.test(id) ? (/spar|tube/.test(id) ? [0, 700, 0] : [0, 700, (m[2] - 1096) * .55]) : /^blade/.test(id) ? null : null
      },
      {
        id: 'hubs', name: 'Hubs and struts', lead: 'Two printed hubs hold all three blades.',
        how: 'Each hub has three sockets, exactly 120° apart. I printed them because I could match the hole to the shaft: 33.4 mm around a 33 mm tube. The struts are thin steel tubes, stiff but light, so the rotor stays easy to start.',
        more: "Our drill bits couldn't cut the struts, so a technician drilled all six on a proper drill press. One hole was slightly off, and we enlarged it to fit.",
        specs: [['Hub hole', '33.4 mm'], ['Shaft', '33 mm'], ['Sockets', '3, at 120°']],
        cam: { yaw: -70, pitch: 21, fill: 1.5 }, focus: /^(hub\[1|struts_high)/, closer: /^hub\[1/, frame: /^hub\[1/, zoom: .4, xray: true, v: {},
        move: (id, m) => /^hub\[1/.test(id) ? [0, 0, 330] : /^struts_high/.test(id) ? [m[0] * .16, m[1] * .16, 330] : null,
        dims: [{ on: /^hub\[1/, a: [-55, 0, 1562], b: [55, 0, 1562], off: [0, 0, 70], t: '110' }]
      },
      {
        id: 'shaft', name: 'Main shaft', lead: 'A hollow tube replaced the solid bar.',
        how: 'The shaft must not bend over its 2 m length. The first plan was a 25 mm solid bar. A wider tube puts the steel further from the centre, where it resists bending better, so it is stiffer and lighter at the same time.',
        more: 'By my section calculation, the tube is about 1.7 times as stiff as the bar and about 40% lighter.',
        choice: [['25 mm solid bar', 'Heavier, and bends more'], ['33 mm tube, 3 mm wall', 'Stiffer and lighter']],
        cam: { yaw: -66, pitch: 15, fill: 1 }, box: [[-70, -70, 1830], [70, 70, 2085]], focus: /^shaft/, frame: /^shaft/, xray: true, v: {},
        move: (id, m) => /^shaft/.test(id) ? null : /^blade/.test(id) ? [...outward(id, 360), 0] : null,
        dims: [{ a: [-16.5, 0, 2000], b: [16.5, 0, 2000], off: [0, 0, 34], t: '33' }]
      },
      {
        id: 'result', name: 'What the test showed', lead: 'The bench test found the weak link: the generator.',
        how: 'I calculated 6.27 W at the shaft. On the bench, the generator gave 0.211 W at most, turned by a hand drill, and lit our bulb only dimly. It needs far more speed than this slow rotor gives.',
        more: "We haven't tested the whole turbine in natural wind yet. The next steps are a faster belt drive or a generator built for low speed, then a field test.",
        bars: [['At the shaft, calculated', 6.27, 'W'], ['Generator, measured', .211, 'W']],
        credit: 'Class project with a team of 22, which I led. Teammates led the drum core and the generator.',
        cam: { yaw: -120, pitch: 8, fill: 1.0 }, v: { spin: 1 }
      }
    ]
  },

};

// The other projects have pages of their own
export const PROJECTS = [
  { name: 'SolaDry', href: 'soladry/', picture: 'pick-soladry.jpg', pick: 'A solar grain dryer for smallholder rice farmers in Leyte.', status: 'First one built in July 2026. Version 2 is a design. Region VIII winner, DA Young Farmers Challenge 2026.', paper: '#ffcd3d', ink: '#1b1705', accent: '#1b1705', on: '#ffcd3d' },
  { name: 'FLAZMA', href: 'flazma/', picture: 'pick-flazma.jpg', pick: 'Fertilizer from air, made with solar power.', status: 'A design for now. Nothing is built yet.', paper: '#3b2c47', ink: '#ffffff', accent: '#ffffff', on: '#2c1f38' }
];

// Each service: heading, bullets, then the words and the address of its example, if there is one
export const SERVICES = [
  ['3D design in Fusion 360', ['Enclosures and brackets', 'Mechanisms and full assemblies', 'Drawings and a parts list', 'Files ready to print or cut'], 'See how I split a long blade', 'turbine/pieces'],
  ['Electronics prototypes', ['ESP32 and Arduino firmware', 'Sensors and displays', 'Wiring maps', 'A case built around the board']],
  ['Engineering research', ['Referenced literature summaries', 'Design calculations', 'Test protocols', 'Build guides and data workbooks'], 'See how I sized the drum', 'turbine/ratio']
];
export const ABOUT = {
  intro: "I'm Arthur Jay C. Javier, a third-year Agricultural and Biosystems Engineering student at Visayas State University and a DOST-SEI scholar.",
  joined: [
    ['DA Young Farmers Challenge 2026', 'Region VIII winner with <a href="soladry/">SolaDry</a>, a solar grain dryer, as part of team AniKultura.'],
    ['DOST-SEI STTP+', 'I lead team Innov8. We presented <a href="flazma/">FLAZMA</a>, fertilizer from air, at Demo Day in General Santos City in November 2026.'],
    ['Wind turbine class project', 'I led the team of 22 that built it.']
  ],
  more: [
    'You can see both SolaDry and FLAZMA in 3D on their pages. What is inside them I can discuss with you in private.',
    'I work part-time, on Philippine time (UTC+8), in English, Tagalog and Cebuano.',
    'My tools are Fusion 360, ESP32, Arduino, Python and C++. I code with AI assistance.'
  ]
};
