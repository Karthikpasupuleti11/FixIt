import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

export const ConfidenceMeter = ({ value = 0, size = 'md', showLabel = true }) => {
  const percentage = Math.round(value * 100);
  
  const getColor = () => {
    if (percentage >= 80) return { color: '#00E055', label: 'HIGH' };
    if (percentage >= 50) return { color: '#FACC15', label: 'MEDIUM' };
    return { color: '#FF3B30', label: 'LOW' };
  };

  const { color, label } = getColor();
  
  const sizes = {
    sm: { width: 80, height: 80, strokeWidth: 6, fontSize: 'text-lg' },
    md: { width: 120, height: 120, strokeWidth: 8, fontSize: 'text-2xl' },
    lg: { width: 160, height: 160, strokeWidth: 10, fontSize: 'text-3xl' },
  };

  const { width, height, strokeWidth, fontSize } = sizes[size];
  const radius = (width - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-2" data-testid="confidence-meter">
      <div className="relative" style={{ width, height }}>
        {/* Background circle */}
        <svg
          width={width}
          height={height}
          className="transform -rotate-90"
        >
          <circle
            cx={width / 2}
            cy={height / 2}
            r={radius}
            fill="none"
            stroke="#1E1E1E"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={width / 2}
            cy={height / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1, ease: 'easeOut' }}
            style={{
              filter: `drop-shadow(0 0 8px ${color}40)`,
            }}
          />
        </svg>
        
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn('font-mono font-bold', fontSize)} style={{ color }}>
            {percentage}%
          </span>
        </div>
      </div>
      
      {showLabel && (
        <div className="flex flex-col items-center">
          <span className="font-heading text-xs uppercase tracking-wider text-text-muted">
            CONFIDENCE
          </span>
          <span 
            className="font-mono text-sm font-bold"
            style={{ color }}
            data-testid="confidence-label"
          >
            {label}
          </span>
        </div>
      )}
    </div>
  );
};

export default ConfidenceMeter;
