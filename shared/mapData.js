// Shared GGM (Gurugram, Haryana) Map Definition — single source of truth
// Playable arena: x in [-24, 24], z in [-20, 20] (48m x 40m compact competitive 1v1 map)
// Every box listed in MAP_COLLIDERS generates accurate physics collision & line-of-sight blocking.

export const MAP_BOUNDS = {
  minX: -24,
  maxX: 24,
  minZ: -20,
  maxZ: 20,
  ceilingY: 16,
  groundY: 0,
};

// Primary and alternate spawn positions (balanced West vs East diagonal)
export const SPAWN_POINTS = {
  p1: [
    { x: -20.8, y: 0.14, z: -2.2, yaw: -Math.PI / 2 },  // Facing East with view past spawn cover
    { x: -20.2, y: 0.14, z: -12.6, yaw: -Math.PI / 2 }, // North alley backup
    { x: -20.2, y: 0.14, z: 12.6, yaw: -Math.PI / 2 },  // South lane backup
  ],
  p2: [
    { x: 20.8, y: 0.14, z: 2.2, yaw: Math.PI / 2 },     // Facing West mirrored
    { x: 20.2, y: 0.14, z: 12.6, yaw: Math.PI / 2 },    // South lane backup
    { x: 20.2, y: 0.14, z: -12.6, yaw: Math.PI / 2 },   // North alley backup
  ],
};

// Helper to create axis-aligned box definition centered at (x, z) resting on bottom y
function box(id, x, yBottom, z, w, h, d, type, extra = {}) {
  return {
    id,
    x,
    y: yBottom,
    z,
    w,
    h,
    d,
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: yBottom,
    maxY: yBottom + h,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    type,
    blocksMovement: extra.blocksMovement ?? true,
    blocksBullets: extra.blocksBullets ?? true,
    ...extra,
  };
}

// Sidewalks (steppable low platforms — players smoothly step onto y=0.14)
export const SIDEWALKS = [
  box('sw_north_main', 0, 0, -5.85, 48, 0.14, 2.7, 'sidewalk', { blocksBullets: false }),
  box('sw_south_main', 0, 0, 5.85, 48, 0.14, 2.7, 'sidewalk', { blocksBullets: false }),
  box('sw_west_end', -21.2, 0, 0, 5.6, 0.14, 40, 'sidewalk', { blocksBullets: false }),
  box('sw_east_end', 21.2, 0, 0, 5.6, 0.14, 40, 'sidewalk', { blocksBullets: false }),
  box('sw_north_alley_n', 0, 0, -18.8, 48, 0.14, 2.4, 'sidewalk', { blocksBullets: false }),
  box('sw_south_lane_s', 0, 0, 18.8, 48, 0.14, 2.4, 'sidewalk', { blocksBullets: false }),
];

// Main architectural buildings separating lanes with clean flanking passages
export const BUILDINGS = [
  // North-West Commercial Shop Block (between North Alley z=-12.5 and Main Road z=-7.2)
  box('bldg_nw_shop', -10.5, 0, -8.8, 9.6, 7.6, 3.2, 'building', {
    wallColor: '#e8d9c0',
    trimColor: '#c96f4b',
    accentColor: '#2c5d63',
    floors: 2,
    style: 'shop',
    signText: 'SHARMA GENERAL STORE',
    signSub: 'GROCERY • DAIRY • RECHARGE',
    signBg: '#1b4965',
    signFg: '#ffcf56',
    signFace: 'south',
    awningColor: '#1f6f78',
    shutterCount: 2,
    hasTank: true,
    tankColor: '#1c2530',
  }),

  // North-East Commercial Shop Block (mirrored across X)
  box('bldg_ne_shop', 10.5, 0, -8.8, 9.6, 7.6, 3.2, 'building', {
    wallColor: '#dfc6a8',
    trimColor: '#8d3b2e',
    accentColor: '#375a47',
    floors: 2,
    style: 'shop',
    signText: 'GGM AUTO & TYRES',
    signSub: 'SECTOR 29 • SERVICE • SPARES',
    signBg: '#7a2021',
    signFg: '#ffe49e',
    signFace: 'south',
    awningColor: '#a63429',
    shutterCount: 2,
    hasTank: true,
    tankColor: '#1d4d8f',
  }),

  // South-West Residential Builder Floor (between Main Road z=7.2 and South Lane z=10.4)
  box('bldg_sw_house', -10.5, 0, 8.8, 9.6, 8.2, 3.2, 'building', {
    wallColor: '#e7b98f',
    trimColor: '#8a5233',
    accentColor: '#f3ebd8',
    floors: 2,
    style: 'house',
    signText: 'PLOT 42 • DLF PHASE IV',
    signSub: 'PRIVATE RESIDENCE',
    signBg: '#f4efe6',
    signFg: '#2d2926',
    signFace: 'north',
    awningColor: '#b5653d',
    hasBalcony: true,
    hasTank: true,
    tankColor: '#1c2530',
  }),

  // South-East Residential Builder Floor
  box('bldg_se_house', 10.5, 0, 8.8, 9.6, 8.2, 3.2, 'building', {
    wallColor: '#c9d7c5',
    trimColor: '#48604c',
    accentColor: '#ece7da',
    floors: 2,
    style: 'house',
    signText: 'PLOT 18 • SUSHANT LOK',
    signSub: 'BLOCK C • GURUGRAM',
    signBg: '#2e4a38',
    signFg: '#f2ead3',
    signFace: 'north',
    awningColor: '#3b6e52',
    hasBalcony: true,
    hasTank: true,
    tankColor: '#1f5394',
  }),

  // Center-North Roadside Chai Stall & Small Kiosk (creates iconic focal point in mid!)
  box('bldg_mid_chai', 0, 0, -9.2, 4.4, 3.4, 2.5, 'kiosk', {
    wallColor: '#e0b84f',
    trimColor: '#8c3b20',
    accentColor: '#1f5e42',
    style: 'chai',
    signText: 'RAJU CHAI & PARATHA',
    signSub: 'MASALA CHAI • MAGGI • MOMOS',
    signBg: '#f5b700',
    signFg: '#1f1a14',
    signFace: 'south',
    awningColor: '#d95d24',
  }),

  // Center-South Guard Cabin / Small Medical Corner Kiosk (balances mid)
  box('bldg_mid_kiosk', 0, 0, 9.2, 4.4, 3.2, 2.5, 'kiosk', {
    wallColor: '#e5e0d5',
    trimColor: '#256078',
    accentColor: '#d45137',
    style: 'medical',
    signText: 'VERMA MEDICAL',
    signSub: '24x7 CHEMIST • FIRST AID',
    signBg: '#19647e',
    signFg: '#ffffff',
    signFace: 'north',
    awningColor: '#1d7874',
  }),

  // North Perimeter Shopfront Buildings (flush at z = -20)
  box('bldg_outer_n1', -14.5, 0, -21.2, 19, 10.5, 2.6, 'perimeter_building', {
    wallColor: '#d8c3a5', trimColor: '#7d4f38', signText: 'CYBER MART 24x7', signBg: '#1d2d44', signFg: '#ffae42', signFace: 'south',
  }),
  box('bldg_outer_n2', 4.5, 0, -21.2, 18.5, 12.2, 2.6, 'perimeter_building', {
    wallColor: '#cfd5dc', trimColor: '#485666', signText: 'GURUGRAM DIGITAL', signBg: '#2b2d42', signFg: '#e0fbfc', signFace: 'south',
  }),
  box('bldg_outer_n3', 19.0, 0, -21.2, 11, 9.6, 2.6, 'perimeter_building', {
    wallColor: '#e2a786', trimColor: '#7f3c26', signText: 'TANDOOR EXPRESS', signBg: '#6d1f1f', signFg: '#ffd166', signFace: 'south',
  }),

  // South Perimeter Residential Facades (flush at z = +20)
  box('bldg_outer_s1', -14.5, 0, 21.2, 19, 11.4, 2.6, 'perimeter_building', {
    wallColor: '#ebd9c1', trimColor: '#9c6644', signFace: 'north',
  }),
  box('bldg_outer_s2', 4.5, 0, 21.2, 18.5, 9.8, 2.6, 'perimeter_building', {
    wallColor: '#cad2c5', trimColor: '#52796f', signFace: 'north',
  }),
  box('bldg_outer_s3', 19.0, 0, 21.2, 11, 10.8, 2.6, 'perimeter_building', {
    wallColor: '#dcc5a9', trimColor: '#7f5539', signFace: 'north',
  }),
];

// Tactical cover walls, concrete dividers, and spawn protection walls
export const WALLS = [
  // Spawn protection boundary walls with wide openings (prevent spawn killing on frame 0)
  box('wall_spawn_w_mid', -17.6, 0, 0, 0.55, 2.35, 3.2, 'wall', { color: '#d8ceb9', capColor: '#a65d3b', gateText: 'WEST GATE' }),
  box('wall_spawn_e_mid', 17.6, 0, 0, 0.55, 2.35, 3.2, 'wall', { color: '#d8ceb9', capColor: '#3a6b6e', gateText: 'EAST GATE' }),

  // Flanking wing walls near spawns for peek fights
  box('wall_spawn_w_n', -18.2, 0, -9.0, 0.5, 1.5, 3.6, 'low_wall', { color: '#cbbda2', capColor: '#8d5524' }),
  box('wall_spawn_w_s', -18.2, 0, 9.0, 0.5, 1.5, 3.6, 'low_wall', { color: '#cbbda2', capColor: '#8d5524' }),
  box('wall_spawn_e_n', 18.2, 0, -9.0, 0.5, 1.5, 3.6, 'low_wall', { color: '#cbbda2', capColor: '#3a6b6e' }),
  box('wall_spawn_e_s', 18.2, 0, 9.0, 0.5, 1.5, 3.6, 'low_wall', { color: '#cbbda2', capColor: '#3a6b6e' }),

  // Center road concrete traffic barrier (classic Indian yellow-and-black painted jersey divider)
  box('barrier_mid_1', 0, 0, 0, 1.1, 1.18, 3.6, 'jersey_barrier'),

  // North alley mid-cover walls (staggered for tactical lane battles)
  box('wall_north_mid_w', -6.8, 0, -14.8, 0.55, 1.45, 2.8, 'low_wall', { color: '#d4c3aa', capColor: '#7a4f38' }),
  box('wall_north_mid_e', 6.8, 0, -14.8, 0.55, 1.45, 2.8, 'low_wall', { color: '#d4c3aa', capColor: '#7a4f38' }),

  // South residential planters / low boundary walls
  box('wall_south_mid_w', -6.8, 0, 14.8, 0.55, 1.45, 2.8, 'planter', { color: '#b56e4e' }),
  box('wall_south_mid_e', 6.8, 0, 14.8, 0.55, 1.45, 2.8, 'planter', { color: '#b56e4e' }),
];

// Parked Indian vehicles (hatchbacks, sedan, scooters, motorcycles) — accurate solid collision boxes
export const VEHICLES = [
  // White hatchback parked near NW shop
  box('car_nw_white', -10.2, 0, -2.95, 3.9, 1.52, 1.72, 'car', {
    color: '#ecebe4', accent: '#1f2329', plate: 'HR 26 DK 4821', orient: 'x',
  }),
  // Silver/red hatchback parked near SE house (balanced diagonal!)
  box('car_se_red', 10.2, 0, 2.95, 3.9, 1.52, 1.72, 'car', {
    color: '#b83c32', accent: '#20242c', plate: 'HR 26 BM 1904', orient: 'x',
  }),
  // Blue compact sedan on SW road shoulder
  box('car_sw_blue', -8.8, 0, 3.1, 3.7, 1.48, 1.66, 'car', {
    color: '#2e5d88', accent: '#1f2329', plate: 'HR 26 CJ 7310', orient: 'x',
  }),
  // Slate silver sedan on NE road shoulder
  box('car_ne_silver', 8.8, 0, -3.1, 3.7, 1.48, 1.66, 'car', {
    color: '#9aa3ad', accent: '#21252b', plate: 'HR 26 EQ 5502', orient: 'x',
  }),
  // Parked Indian scooters in North Market Alley
  box('scooter_n1', -12.6, 0, -13.2, 1.8, 1.15, 0.72, 'scooter', { color: '#e6e8ec', seat: '#26211e' }),
  box('scooter_n2', 12.6, 0, -13.2, 1.8, 1.15, 0.72, 'scooter', { color: '#c0392b', seat: '#221f1c' }),
  // Auto-rickshaw iconic yellow/green parked near center-west south corner (huge Gurugram vibe!)
  box('auto_mid_west', -3.6, 0, 2.95, 2.7, 1.72, 1.38, 'auto', { color: '#1b6f47', topColor: '#f4c531', plate: 'HR 55 AA 2901' }),
  box('auto_mid_east', 3.6, 0, -2.95, 2.7, 1.72, 1.38, 'auto', { color: '#1b6f47', topColor: '#f4c531', plate: 'HR 55 AA 4118' }),
];

// Wooden & metal crates, roadside dustbins, vendor stalls, barrels
export const PROPS = [
  // Midfield crouch/peek crate stacks
  box('crate_mid_n1', -2.6, 0.14, -6.2, 1.05, 1.02, 1.05, 'wood_crate'),
  box('crate_mid_n2', 2.6, 0.14, -6.2, 1.05, 1.02, 1.05, 'wood_crate'),
  box('crate_mid_s1', -2.6, 0.14, 6.2, 1.05, 1.02, 1.05, 'metal_crate'),
  box('crate_mid_s2', 2.6, 0.14, 6.2, 1.05, 1.02, 1.05, 'metal_crate'),

  // Double-height crate stack in North alley center for cover & visual height
  box('crate_n_c1', 0, 0, -14.8, 1.25, 1.15, 1.25, 'wood_crate'),
  box('crate_n_c2', 0, 1.15, -14.8, 1.05, 0.92, 1.05, 'metal_crate'),
  box('crate_n_c3', 1.3, 0, -15.0, 1.1, 0.92, 1.1, 'wood_crate'),

  // Symmetric cover boxes in South residential lane
  box('crate_s_c1', 0, 0, 14.8, 1.25, 1.15, 1.25, 'metal_crate'),
  box('crate_s_c2', 0, 1.15, 14.8, 1.05, 0.92, 1.05, 'wood_crate'),
  box('crate_s_c3', -1.3, 0, 15.0, 1.1, 0.92, 1.1, 'metal_crate'),

  // Spawn courtyard cover crates (symmetrical)
  box('crate_w_nw', -16.8, 0, -4.6, 1.1, 1.0, 1.1, 'wood_crate'),
  box('crate_w_sw', -16.8, 0, 4.6, 1.1, 1.0, 1.1, 'metal_crate'),
  box('crate_e_ne', 16.8, 0, -4.6, 1.1, 1.0, 1.1, 'wood_crate'),
  box('crate_e_se', 16.8, 0, 4.6, 1.1, 1.0, 1.1, 'metal_crate'),

  // Roadside blue/green Swachh Bharat dustbins
  box('bin_w', -15.2, 0.14, -6.4, 0.65, 1.02, 0.65, 'dustbin', { color: '#1b6ca8' }),
  box('bin_e', 15.2, 0.14, 6.4, 0.65, 1.02, 0.65, 'dustbin', { color: '#2b8a3e' }),
  box('bin_n', -4.2, 0.14, -18.2, 0.65, 1.02, 0.65, 'dustbin', { color: '#2b8a3e' }),
  box('bin_s', 4.2, 0.14, 18.2, 0.65, 1.02, 0.65, 'dustbin', { color: '#1b6ca8' }),

  // Roadside fruit/vegetable wooden carts (balanced in outer alleys)
  box('cart_nw', -14.8, 0, -15.6, 2.2, 1.18, 1.05, 'stall_cart', { canopyColor: '#c94a38' }),
  box('cart_se', 14.8, 0, 15.6, 2.2, 1.18, 1.05, 'stall_cart', { canopyColor: '#d98a1c' }),

  // Electric utility pole bases (thin solid collision cylinders approximated as AABBs)
  box('pole_nw', -15.6, 0.14, -5.0, 0.34, 7.6, 0.34, 'pole'),
  box('pole_ne', 15.6, 0.14, -5.0, 0.34, 7.6, 0.34, 'pole'),
  box('pole_sw', -15.6, 0.14, 5.0, 0.34, 7.6, 0.34, 'pole'),
  box('pole_se', 15.6, 0.14, 5.0, 0.34, 7.6, 0.34, 'pole'),
  box('pole_mid_w', -5.4, 0.14, -5.0, 0.34, 7.6, 0.34, 'pole'),
  box('pole_mid_e', 5.4, 0.14, 5.0, 0.34, 7.6, 0.34, 'pole'),

  // Tree trunks (canopies are visual only so players don't snag overhead)
  box('tree_sw_1', -11.5, 0.14, 15.2, 0.48, 3.0, 0.48, 'tree', { canopyScale: 1.25 }),
  box('tree_se_1', 11.5, 0.14, 15.2, 0.48, 3.0, 0.48, 'tree', { canopyScale: 1.2 }),
  box('tree_nw_1', -16.8, 0.14, -18.3, 0.44, 2.8, 0.44, 'tree', { canopyScale: 1.05 }),
  box('tree_ne_1', 16.8, 0.14, -18.3, 0.44, 2.8, 0.44, 'tree', { canopyScale: 1.05 }),
  box('tree_w_end', -22.8, 0.14, 8.2, 0.48, 2.9, 0.48, 'tree', { canopyScale: 1.15 }),
  box('tree_e_end', 22.8, 0.14, -8.2, 0.48, 2.9, 0.48, 'tree', { canopyScale: 1.15 }),
];

// Invisible outer arena boundary walls (prevent leaving playable area)
export const BOUNDARY_WALLS = [
  box('bound_west', -24.5, -1, 0, 1.0, 18, 44, 'boundary', { visible: false }),
  box('bound_east', 24.5, -1, 0, 1.0, 18, 44, 'boundary', { visible: false }),
  box('bound_north', 0, -1, -20.5, 52, 18, 1.0, 'boundary', { visible: false }),
  box('bound_south', 0, -1, 20.5, 52, 18, 1.0, 'boundary', { visible: false }),
];

// Decorative overhead electric wire pairs connecting poles (visual only)
export const WIRE_PAIRS = [
  { from: [-15.6, 6.9, -5.0], to: [-5.4, 6.9, -5.0] },
  { from: [-5.4, 6.9, -5.0], to: [15.6, 6.9, -5.0] },
  { from: [-15.6, 6.9, 5.0], to: [5.4, 6.9, 5.0] },
  { from: [5.4, 6.9, 5.0], to: [15.6, 6.9, 5.0] },
  { from: [-15.6, 6.5, -5.0], to: [-15.6, 6.5, 5.0] },
  { from: [15.6, 6.5, -5.0], to: [15.6, 6.5, 5.0] },
  { from: [-5.4, 6.6, -5.0], to: [5.4, 6.6, 5.0] },
];

// Street direction boards (iconic green Gurugram highway/sector boards)
export const SIGN_POSTS = [
  { x: -19.2, z: -5.2, rotY: Math.PI / 2, line1: '← DLF CYBER HUB 3 KM', line2: 'SECTOR 29 • MG ROAD →' },
  { x: 19.2, z: 5.2, rotY: -Math.PI / 2, line1: '← NH-48 • IFFCO CHOWK', line2: 'GOLF COURSE RD →' },
];

// Combined solid colliders array used by both client physics and server hit-detection
export const MAP_COLLIDERS = [
  ...SIDEWALKS,
  ...BUILDINGS,
  ...WALLS,
  ...VEHICLES,
  ...PROPS,
  ...BOUNDARY_WALLS,
];

// Pre-filtered bullet-blocking colliders (excludes sidewalks)
export const BULLET_COLLIDERS = MAP_COLLIDERS.filter((c) => c.blocksBullets !== false);

// Pre-filtered movement-blocking colliders
export const MOVEMENT_COLLIDERS = MAP_COLLIDERS.filter((c) => c.blocksMovement !== false);
