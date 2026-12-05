import type { Settings } from './types';

/* The price list a fresh install starts with. Everything here is editable
   in Settings and prices; the UPI fields are editable by a super admin only. */
export const DEFAULT_SETTINGS: Settings = {
  v: 7,
  studio: 'Namaste Production Studio',
  phone: '+91 90167 04059',
  address:
    '1312, Solaris Business Hub, Sola Rd, opp. The National Higher Secondary School, Vardhmannagar Society, C.P. Nagar-1, Memnagar, Ahmedabad, Gujarat 380063',
  map: 'https://maps.app.goo.gl/M2qXHkJL5geq2SRt6',
  studioSvc: [
    { id: 's1', name: 'Podcast Production Service (1 Camera)', aura: 2500, void: 3000 },
    { id: 's2', name: 'Podcast Production Service (2 Camera)', aura: 3000, void: 3500 },
    { id: 's3', name: 'Podcast Production Service (3 Camera)', aura: 4000, void: 4500 },
    { id: 's4', name: 'Podcast Production Service (Studio with Light)', aura: 999, void: 1499 },
  ],
  outdoorSvc: [{ id: 'o1', name: 'Outdoor Podcast Production Services', price: 5000, unit: 'hour' }],
  addons: [
    { id: 'a0', name: 'Table Setup', price: 0 },
    { id: 'a1', name: 'Green Screen', price: 700 },
    { id: 'a2', name: 'Extra Camera', price: 1500 },
    { id: 'a3', name: 'Collar Mic', price: 300 },
    { id: 'a4', name: 'Gobo Light', price: 500 },
    { id: 'a5', name: 'Extra Light', price: 700 },
    { id: 'a6', name: 'Extra Shure Podcast Mic', price: 700 },
    { id: 'a7', name: 'Teleprompter', price: 500 },
  ],
  editing: [
    { id: 'e1', name: 'Podcast Timeline Editing', price: 80, unit: 'minute' },
    { id: 'e2', name: 'Podcast Reel Editing', price: 1200, unit: 'reel' },
    { id: 'e3', name: 'Podcast Research and Questions', price: 4000, unit: 'item' },
    { id: 'e4', name: 'Podcast Intro Editing', price: 3000, unit: 'item' },
    { id: 'e5', name: 'Thumbnail Editing (3 Thumbnail Options)', price: 1000, unit: 'item' },
  ],
  promos: [{ id: 'p1', code: 'WELCOME10', type: 'pct', value: 10, active: true }],
  fullPay: { type: 'amt', value: 0, except: [] },
  gbPerHour: 60,
  upi0: 'akashkathrotiya2002-2@okaxis',
  pn0: 'Namaste Production Studio',
  upi1: 'upsuremedia@aubank',
  pn1: 'Upsure Media',
};
