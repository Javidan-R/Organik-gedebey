import { motion } from '@/lib/motion';
const leaves = Array.from({ length: 15 }, (_, id) => ({
  id,
  x: (id * 37 + 11) % 100,
  y: (id * 53 + 19) % 100,
  rotation: (id * 97) % 360,
  scale: 0.5 + (id % 7) / 14,
  delay: (id % 9) / 4.5,
  duration: 4 + (id % 5) / 2.5,
}));

export function OrganicBackgroundDecor() {
  const leafEmojis = ['🍃', '🌿', '🍂', '🌱', '🌾'];

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {leaves.map((leaf) => (
        <motion.div
          key={leaf.id}
          initial={{ opacity: 0, scale: 0, rotate: -180 }}
          animate={{
            opacity: 0.15,
            scale: leaf.scale,
            rotate: leaf.rotation,
            y: [0, -30, 0],
          }}
          transition={{
            duration: 1,
            delay: leaf.delay,
            y: {
              duration: leaf.duration,
              repeat: Infinity,
              ease: 'easeInOut',
            },
          }}
          style={{
            position: 'absolute',
            left: `${leaf.x}%`,
            top: `${leaf.y}%`,
            fontSize: `${20 + leaf.scale * 20}px`,
          }}
        >
          {leafEmojis[leaf.id % leafEmojis.length]}
        </motion.div>
      ))}
    </div>
  );
}
