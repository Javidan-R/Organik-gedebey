import { motion } from '@/lib/motion';

interface OrganicSeparatorProps {
  small?: boolean;
}

export function OrganicSeparator({ small = false }: OrganicSeparatorProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scaleX: 0 }}
      whileInView={{ opacity: 1, scaleX: 1 }}
      viewport={{ once: true }}
      className={`relative my-${small ? '8' : '12'} w-full`}
    >
      {/* Main Line */}
      <div className="h-px bg-gradient-to-r from-transparent via-emerald-300 to-transparent" />

      {/* Decorative Elements */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-emerald-400" />
        <div className="w-1 h-1 rounded-full bg-emerald-300" />
        <div className="w-2 h-2 rounded-full bg-emerald-400" />
      </div>

      {/* Side Decorations */}
      {!small && (
        <>
          <div className="absolute left-1/4 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-emerald-200" />
          <div className="absolute right-1/4 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-emerald-200" />
        </>
      )}
    </motion.div>
  );
}
