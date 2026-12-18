// ゴトモンの おうち: the child's own rooms for the Gotomon they caught (apart from the dex),
// and いつもの チーム (up to six, shown first wherever a Gotomon is chosen).
// Pure: a house comes in, a new house goes out; the service saves it. Nothing here can
// remove a Gotomon from the collection — a room only says where it lives.

export const HOME_ROOM = 'home';
export const MAX_ROOMS = 12;
export const MAX_TEAM = 6;
export const ROOM_NAME_MAX = 10;
export const ROOM_COLORS = Object.freeze([
  Object.freeze({ id: 'green', name: 'みどり', color: '#9fdc8c' }),
  Object.freeze({ id: 'sky', name: 'みずいろ', color: '#9fd3f2' }),
  Object.freeze({ id: 'sun', name: 'きいろ', color: '#ffe07a' }),
  Object.freeze({ id: 'peach', name: 'もも', color: '#ffbfcf' }),
  Object.freeze({ id: 'grape', name: 'むらさき', color: '#cdb8ff' }),
  Object.freeze({ id: 'orange', name: 'だいだい', color: '#ffc58a' }),
]);
export const ROOM_NAME_IDEAS = Object.freeze(['つよい チーム', 'しんかを めざす', 'おきにいり', 'これから そだてる', 'かっこいい', 'かわいい']);

const colorIds = new Set(ROOM_COLORS.map(item => item.id));
const homeRoom = () => ({ id: HOME_ROOM, name: 'はじめの へや', color: 'green' });
export const cleanRoomName = name => String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, ROOM_NAME_MAX);

// A house that is safe to use: the home room first, known colors, places and team only for
// Gotomon the child has, nobody twice. Unplaced Gotomon (new catches) live in the home room.
export function normalizeHouse(house, ownedIds = []) {
  const owned = new Set(ownedIds);
  const rooms = [homeRoom()];
  for (const room of Array.isArray(house?.rooms) ? house.rooms : []) {
    if (rooms.length >= MAX_ROOMS || typeof room?.id !== 'string' || !/^r\d{1,6}$/.test(room.id) || rooms.some(item => item.id === room.id)) continue;
    const name = cleanRoomName(room.name);
    if (!name) continue;
    rooms.push({ id: room.id, name, color: colorIds.has(room.color) ? room.color : 'green' });
  }
  const home = (Array.isArray(house?.rooms) ? house.rooms : []).find(room => room?.id === HOME_ROOM);
  if (home) { const name = cleanRoomName(home.name); if (name) rooms[0].name = name; if (colorIds.has(home.color)) rooms[0].color = home.color; }
  const roomIds = new Set(rooms.map(room => room.id));
  const places = {};
  for (const [id, roomId] of Object.entries(house?.places && typeof house.places === 'object' ? house.places : {})) {
    if (owned.has(id) && roomIds.has(roomId) && roomId !== HOME_ROOM) places[id] = roomId;
  }
  const team = [...new Set(Array.isArray(house?.team) ? house.team : [])].filter(id => owned.has(id)).slice(0, MAX_TEAM);
  return { version: 1, rooms, places, team };
}

export const roomOf = (house, id) => house.places[id] ?? HOME_ROOM;
// The members of each room, in the order they were caught.
export function roomMembers(house, ownedIds, roomId) {
  return ownedIds.filter(id => roomOf(house, id) === roomId);
}

export function addRoom(house, { name, color = 'green' } = {}) {
  const clean = cleanRoomName(name);
  if (!clean || house.rooms.length >= MAX_ROOMS) return null;
  let n = 1; while (house.rooms.some(room => room.id === `r${n}`)) n++;
  const room = { id: `r${n}`, name: clean, color: colorIds.has(color) ? color : 'green' };
  return { house: { ...house, rooms: [...house.rooms, room] }, room };
}
export function editRoom(house, roomId, { name, color } = {}) {
  const room = house.rooms.find(item => item.id === roomId);
  if (!room) return null;
  const nextName = name === undefined ? room.name : cleanRoomName(name);
  if (!nextName || (color !== undefined && !colorIds.has(color))) return null;
  return { ...house, rooms: house.rooms.map(item => item.id === roomId ? { ...item, name: nextName, color: color ?? item.color } : item) };
}
// Removing a room never loses anyone: its Gotomon go back to the home room.
export function removeRoom(house, roomId) {
  if (roomId === HOME_ROOM || !house.rooms.some(room => room.id === roomId)) return null;
  const places = Object.fromEntries(Object.entries(house.places).filter(([, place]) => place !== roomId));
  return { ...house, rooms: house.rooms.filter(room => room.id !== roomId), places };
}
export function moveTo(house, ids, roomId) {
  if (!house.rooms.some(room => room.id === roomId)) return null;
  const places = { ...house.places };
  for (const id of ids) { if (roomId === HOME_ROOM) delete places[id]; else places[id] = roomId; }
  return { ...house, places };
}
// In or out of いつもの チーム; a seventh is refused (the child takes one out first).
export function toggleTeam(house, id) {
  if (house.team.includes(id)) return { ...house, team: house.team.filter(item => item !== id) };
  if (house.team.length >= MAX_TEAM) return null;
  return { ...house, team: [...house.team, id] };
}

// The saved shape is strict (validation on every save).
export function validateHouse(house) {
  if (!house || typeof house !== 'object' || Array.isArray(house) || house.version !== 1) throw new Error('Invalid house');
  if (!Array.isArray(house.rooms) || !house.rooms.length || house.rooms.length > MAX_ROOMS) throw new Error('Invalid house rooms');
  const ids = new Set();
  for (const room of house.rooms) {
    if (!room || typeof room.id !== 'string' || !(room.id === HOME_ROOM || /^r\d{1,6}$/.test(room.id)) || ids.has(room.id)) throw new Error('Invalid house room');
    if (typeof room.name !== 'string' || !room.name || room.name.length > ROOM_NAME_MAX || !colorIds.has(room.color)) throw new Error('Invalid house room');
    ids.add(room.id);
  }
  if (house.rooms[0].id !== HOME_ROOM) throw new Error('Invalid house rooms');
  if (!house.places || typeof house.places !== 'object' || Array.isArray(house.places)) throw new Error('Invalid house places');
  for (const [id, roomId] of Object.entries(house.places)) if (!id || !ids.has(roomId) || roomId === HOME_ROOM) throw new Error('Invalid house place');
  if (!Array.isArray(house.team) || house.team.length > MAX_TEAM || new Set(house.team).size !== house.team.length ||
      house.team.some(id => typeof id !== 'string' || !id)) throw new Error('Invalid house team');
}
