import { motion } from '@/lib/motion';
import { useEffect, useState } from 'react';

export function OrganicBackgroundDecor() {
  const [leaves, setLeaves] = useState<Array<{ id: number; x: number; y: number; rotation: number; scale: number; delay: number }>>([]);

  useEffect(() => {
    const newLeaves = Array.from({ length: 15 }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      rotation: Math.random() * 360,
      scale: 0.5 + Math.random() * 0.5,
      delay: Math.random() * 2,
    }));
    setLeaves(newLeaves);
  }, []);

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
              duration: 4 + Math.random() * 2,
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
