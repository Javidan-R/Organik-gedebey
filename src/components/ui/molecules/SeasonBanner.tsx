import { motion } from '@/lib/motion';
import { Sparkles, Snowflake, Sun, Cloud, Flower, Leaf } from 'lucide-react';

interface SeasonBannerProps {
  season?: 'spring' | 'summer' | 'autumn' | 'winter';
  title?: string;
  subtitle?: string;
  ctaText?: string;
  onCTAClick?: () => void;
}

const seasonConfig = {
  spring: {
    icon: Flower,
    gradient: 'from-pink-400 to-rose-400',
    bgColor: 'bg-pink-50',
    defaultTitle: 'Bahar Məhsulları',
    defaultSubtitle: 'Təzə çiçək və meyvələr',
  },
  summer: {
    icon: Sun,
    gradient: 'from-amber-400 to-orange-400',
    bgColor: 'bg-amber-50',
    defaultTitle: 'Yay Kənd Təsirleri',
    defaultSubtitle: 'Günəş və təzəlik',
  },
  autumn: {
    icon: Leaf,
    gradient: 'from-orange-500 to-red-500',
    bgColor: 'bg-orange-50',
    defaultTitle: 'Payız Məhsulları',
    defaultSubtitle: 'Mövsümün dadı',
  },
  winter: {
    icon: Snowflake,
    gradient: 'from-blue-400 to-cyan-400',
    bgColor: 'bg-blue-50',
    defaultTitle: 'Qış İstiqləri',
    defaultSubtitle: 'Sıcacq məhsullar',
  },
};

export function SeasonBanner({
  season = 'spring',
  title,
  subtitle,
  ctaText = 'Sifariş Ver',
  onCTAClick,
}: SeasonBannerProps) {
  const config = seasonConfig[season];
  const Icon = config.icon;

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className={`${config.bgColor} rounded-3xl p-6 md:p-8 overflow-hidden relative`}
    >
      {/* Background Decorations */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-white/20 to-transparent rounded-full -translate-y-1/2 translate-x-1/2" />
      <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-white/20 to-transparent rounded-full translate-y-1/2 -translate-x-1/2" />

      <div className="relative z-10">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', delay: 0.2 }}
              className={`w-14 h-14 rounded-2xl bg-gradient-to-r ${config.gradient} flex items-center justify-center mb-4 shadow-lg`}
            >
              <Icon className="w-7 h-7 text-white" />
            </motion.div>

            <h2 className="text-2xl md:text-3xl font-black text-slate-800 mb-2">
              {title || config.defaultTitle}
            </h2>
            <p className="text-slate-600 mb-6">{subtitle || config.defaultSubtitle}</p>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onCTAClick}
              className={`bg-gradient-to-r ${config.gradient} text-white px-6 py-3 rounded-xl font-bold shadow-lg hover:shadow-xl transition-shadow flex items-center gap-2`}
            >
              <Sparkles className="w-4 h-4" />
              {ctaText}
            </motion.button>
          </div>

          {/* Decorative Icon */}
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 0.15, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="hidden md:block"
          >
            <Icon className="w-32 h-32 text-slate-400" />
          </motion.div>
        </div>
      </div>
    </motion.section>
  );
}
