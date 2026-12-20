import { motion } from '@/lib/motion';
import { Gift, X, Sparkles } from 'lucide-react';
import { useState } from 'react';

export function TopBarnBanner() {
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  return (
    <motion.div
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      className="bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white py-3 px-4"
    >
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ rotate: [0, 10, -10, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <Gift className="w-5 h-5" />
          </motion.div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            <p className="text-sm font-bold">
              İlk sifarişinizdə <span className="text-2xl font-black">15%</span> endirim!
            </p>
          </div>
        </div>
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setIsVisible(false)}
          className="p-1 hover:bg-white/20 rounded-full transition-colors"
        >
          <X className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.div>
  );
}
