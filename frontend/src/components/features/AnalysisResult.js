import React from 'react';
import { motion } from 'framer-motion';
import { Cpu, HardDrive, Tag, Activity, Clock, FileText } from 'lucide-react';
import { ConfidenceMeter } from './ConfidenceMeter';
import { ToolsList } from './ToolsList';
import { SafetyBadge } from './SafetyBadge';
import { cn } from '../../lib/utils';

export const AnalysisResult = ({ 
  deviceInfo,
  diagnosis,
  safetyCheck,
  className,
  isLoading = false
}) => {
  if (isLoading) {
    return (
      <div className="w-full max-w-3xl mx-auto space-y-6 animate-pulse">
        <div className="h-8 bg-surface-highlight w-1/3" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-surface h-48" />
          <div className="bg-surface h-48" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn('w-full max-w-3xl mx-auto space-y-8', className)} data-testid="analysis-result">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-2xl font-bold uppercase tracking-tight text-white">
            ANALYSIS COMPLETE
          </h2>
          <p className="text-text-muted text-sm mt-1">AI-powered diagnosis results</p>
        </div>
        {safetyCheck && (
          <SafetyBadge 
            risk={diagnosis?.safety_risk} 
            mode={safetyCheck.mode}
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Device Info Card */}
        {deviceInfo && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-surface border border-border p-5 space-y-4 hud-brackets relative"
            data-testid="device-info-card"
          >
            <div className="flex items-center gap-2 mb-4">
              <HardDrive className="w-4 h-4 text-secondary" />
              <span className="font-heading text-sm uppercase tracking-wide text-secondary">
                Device Identified
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <span className="font-mono text-xs text-text-muted block">TYPE</span>
                <span className="text-white font-medium" data-testid="device-type">
                  {deviceInfo.device_type || 'Unknown'}
                </span>
              </div>
              <div>
                <span className="font-mono text-xs text-text-muted block">BRAND</span>
                <span className="text-white font-medium" data-testid="device-brand">
                  {deviceInfo.brand || 'Unknown'}
                </span>
              </div>
              <div>
                <span className="font-mono text-xs text-text-muted block">MODEL</span>
                <span className="text-white font-medium font-mono" data-testid="device-model">
                  {deviceInfo.model || 'Unknown'}
                </span>
              </div>
            </div>

            {/* Confidence for device ID */}
            <div className="pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-text-muted">ID CONFIDENCE</span>
                <span className="font-mono text-sm text-secondary">
                  {Math.round((deviceInfo.confidence || 0) * 100)}%
                </span>
              </div>
              <div className="h-1 bg-surface-highlight mt-2 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(deviceInfo.confidence || 0) * 100}%` }}
                  transition={{ duration: 0.5 }}
                  className="h-full bg-secondary"
                />
              </div>
            </div>
          </motion.div>
        )}

        {/* Diagnosis Card */}
        {diagnosis && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-surface border border-border p-5 lg:col-span-2"
            data-testid="diagnosis-card"
          >
            <div className="flex items-center gap-2 mb-4">
              <Cpu className="w-4 h-4 text-primary" />
              <span className="font-heading text-sm uppercase tracking-wide text-primary">
                Diagnosis
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left: Diagnosis details */}
              <div className="md:col-span-2 space-y-4">
                <div>
                  <span className="font-mono text-xs text-text-muted block mb-1">BROKEN PART</span>
                  <span className="text-white text-lg font-medium" data-testid="broken-part">
                    {diagnosis.broken_part || 'Unknown'}
                  </span>
                </div>

                <div>
                  <span className="font-mono text-xs text-text-muted block mb-1">DIAGNOSIS</span>
                  <p className="text-text-secondary text-sm leading-relaxed" data-testid="diagnosis-text">
                    {diagnosis.diagnosis || 'No diagnosis available'}
                  </p>
                </div>

                <div>
                  <span className="font-mono text-xs text-text-muted block mb-1">REASONING</span>
                  <p className="text-text-muted text-sm leading-relaxed font-mono bg-surface-highlight p-3" 
                     data-testid="reasoning-text">
                    {diagnosis.reasoning_summary || 'No reasoning available'}
                  </p>
                </div>
              </div>

              {/* Right: Confidence meter */}
              <div className="flex flex-col items-center justify-center">
                <ConfidenceMeter value={diagnosis.confidence || 0} size="md" />
              </div>
            </div>

            {/* Tools */}
            {diagnosis.tools_required?.length > 0 && (
              <div className="pt-4 mt-4 border-t border-border">
                <ToolsList tools={diagnosis.tools_required} />
              </div>
            )}
          </motion.div>
        )}
      </div>

      {/* Symptoms observed */}
      {deviceInfo?.observed_symptoms && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-surface border border-border p-5"
          data-testid="symptoms-card"
        >
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-warning" />
            <span className="font-heading text-sm uppercase tracking-wide text-warning">
              Observed Symptoms
            </span>
          </div>
          <p className="text-text-secondary leading-relaxed">
            {deviceInfo.observed_symptoms}
          </p>
        </motion.div>
      )}

      {/* Safety Notice */}
      {safetyCheck && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className={cn(
            "border p-5",
            safetyCheck.repair_allowed 
              ? "bg-success/5 border-success/30" 
              : "bg-warning/5 border-warning/30"
          )}
          data-testid="safety-notice-card"
        >
          <div className="flex items-start gap-3">
            <FileText className={cn(
              "w-5 h-5 flex-shrink-0",
              safetyCheck.repair_allowed ? "text-success" : "text-warning"
            )} />
            <div>
              <span className={cn(
                "font-heading text-sm uppercase tracking-wide block mb-1",
                safetyCheck.repair_allowed ? "text-success" : "text-warning"
              )}>
                Safety Assessment
              </span>
              <p className="text-text-secondary text-sm">
                {safetyCheck.safety_notice}
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};

export default AnalysisResult;
