/**
 * Instagram Trending Music Service
 * Provides a curated list of songs currently trending on Instagram/Reels.
 */

export const TRENDING_BOLLYWOOD = [
  { name: 'Tauba Tauba', artist: 'Karan Aujla', cover: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&h=500&fit=crop' },
  { name: 'Sajni', artist: 'Arijit Singh', cover: 'https://images.unsplash.com/photo-1493225255756-d9584f8606e9?w=500&h=500&fit=crop' },
  { name: 'Soulmate', artist: 'Badshah', cover: 'https://images.unsplash.com/photo-1459749411177-042180ce673c?w=500&h=500&fit=crop' },
  { name: 'Tilasmi Bahein', artist: 'Shreya Ghoshal', cover: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&h=500&fit=crop' },
  { name: 'O Sajana', artist: 'Badshah', cover: 'https://images.unsplash.com/photo-1514525253344-03da3b482250?w=500&h=500&fit=crop' },
  { name: 'Husn', artist: 'Anuv Jain', cover: 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&h=500&fit=crop' },
  { name: 'Jo Tum Saath Ho', artist: 'Arijit Singh', cover: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=500&h=500&fit=crop' },
  { name: 'Naina', artist: 'Diljit Dosanjh', cover: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=500&h=500&fit=crop' },
  { name: 'Ve Haaniyaan', artist: 'Danny', cover: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=500&h=500&fit=crop' },
  { name: 'Zaalim', artist: 'Badshah', cover: 'https://images.unsplash.com/photo-1496293455970-f8581aae0e3c?w=500&h=500&fit=crop' }
];

export const TRENDING_INTERNATIONAL = [
  { name: 'Espresso', artist: 'Sabrina Carpenter', cover: 'https://images.unsplash.com/photo-1510915228340-29c85a43dcfe?w=500&h=500&fit=crop' },
  { name: 'Not Like Us', artist: 'Kendrick Lamar', cover: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=500&h=500&fit=crop' },
  { name: 'Million Dollar Baby', artist: 'Tommy Richman', cover: 'https://images.unsplash.com/photo-1526218626217-dc65a29bb444?w=500&h=500&fit=crop' },
  { name: 'Birds of a Feather', artist: 'Billie Eilish', cover: 'https://images.unsplash.com/photo-1514320298357-996a8040a66d?w=500&h=500&fit=crop' },
  { name: 'Fortnight', artist: 'Taylor Swift', cover: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&h=500&fit=crop' },
  { name: 'Lunch', artist: 'Billie Eilish', cover: 'https://images.unsplash.com/photo-1459749411177-042180ce673c?w=500&h=500&fit=crop' },
  { name: 'Pink+White', artist: 'Frank Ocean', cover: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&h=500&fit=crop' },
  { name: 'Good Luck, Babe!', artist: 'Chappell Roan', cover: 'https://images.unsplash.com/photo-1557683316-973673baf926?w=500&h=500&fit=crop' },
  { name: 'A Bar Song (Tipsy)', artist: 'Shaboozey', cover: 'https://images.unsplash.com/photo-1493225255756-d9584f8606e9?w=500&h=500&fit=crop' },
  { name: 'Houdini', artist: 'Eminem', cover: 'https://images.unsplash.com/photo-1458560871784-56d23406c091?w=500&h=500&fit=crop' }
];

export const getTrendingSongs = (category = 'all') => {
  if (category === 'bollywood') return TRENDING_BOLLYWOOD;
  if (category === 'international') return TRENDING_INTERNATIONAL;
  return [...TRENDING_BOLLYWOOD, ...TRENDING_INTERNATIONAL];
};
