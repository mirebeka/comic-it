// 0) ha még nincs választás → ezt mutassa a header
const DEFAULT_AVATAR = '/avatars/default.png';

// 1) mely képekből választhat az avatar picker
const PICK_OPTIONS = [
  '/avatars/avatar1_plain.png',
  '/avatars/avatar2_plain.png',
  '/avatars/avatar3_plain.png',
  '/avatars/avatar4_plain.png',
];

// 2) választott -> headerben megjelenő (mapping “csavar”)
const HEADER_MAP = {
  '/avatars/avatar1_plain.png': '/avatars/avatar1.png',
  '/avatars/avatar2_plain.png': '/avatars/avatar2.png',
  '/avatars/avatar3_plain.png': '/avatars/avatar3.png',
  '/avatars/avatar4_plain.png': '/avatars/avatar4.png',
};

// 3) a headerben megjelenítendő URL-t adja vissza (mapping + default)
function resolveHeaderAvatar(saved) {
  if (saved && HEADER_MAP[saved]) return HEADER_MAP[saved];
  if (saved) return saved;
  return DEFAULT_AVATAR;
}

export { DEFAULT_AVATAR, PICK_OPTIONS, HEADER_MAP, resolveHeaderAvatar };
