import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, AlertTriangle, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { Button } from '../ui/button';
import { ProgressBar } from './ProgressBar';
import { SafetyBadge } from './SafetyBadge';
import { cn } from '../../lib/utils';

export const RepairWizard = ({ 
  steps = [], 
  onComplete, 
  onReset,
  safetyRisk = 'low',
  className 
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState([]);

  const handleNext = () => {
    if (!completedSteps.includes(currentStep)) {
      setCompletedSteps([...completedSteps, currentStep]);
    }
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete?.();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const step = steps[currentStep];

  if (!steps.length) {
    return (
      <div className="text-center py-12 text-text-muted">
        No repair steps available.
      </div>
    );
  }

  return (
    <div className={cn('w-full max-w-2xl mx-auto space-y-6', className)} data-testid="repair-wizard">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-xl font-bold uppercase tracking-tight text-white">
          REPAIR PROCEDURE
        </h2>
        <SafetyBadge risk={safetyRisk} />
      </div>

      {/* Progress */}
      <ProgressBar steps={steps} currentStep={currentStep} />

      {/* Current step card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
          className="bg-surface border border-border p-6 space-y-4"
        >
          {/* Step number */}
          <div className="flex items-center gap-3">
            <div className={cn(
              "w-10 h-10 flex items-center justify-center font-mono text-lg font-bold",
              completedSteps.includes(currentStep) 
                ? "bg-success text-black" 
                : "bg-primary text-white"
            )}>
              {completedSteps.includes(currentStep) ? (
                <Check className="w-5 h-5" />
              ) : (
                step?.step || currentStep + 1
              )}
            </div>
            <div className="flex-1">
              <span className="font-mono text-xs text-text-muted">STEP {currentStep + 1}</span>
            </div>
          </div>

          {/* Instruction */}
          <div className="pl-[52px]">
            <p className="text-white text-lg leading-relaxed" data-testid="step-instruction">
              {step?.instruction}
            </p>
          </div>

          {/* Safety note */}
          {step?.safety_note && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="ml-[52px] bg-warning/10 border border-warning/20 p-4 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
              <p className="text-sm text-warning/90" data-testid="step-safety-note">
                {step.safety_note}
              </p>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex items-center justify-between gap-4">
        <Button
          variant="outline"
          onClick={handlePrev}
          disabled={currentStep === 0}
          className="border-border hover:border-primary disabled:opacity-50"
          data-testid="prev-step-btn"
        >
          <ChevronLeft className="w-4 h-4 mr-2" />
          Previous
        </Button>

        <Button
          variant="outline"
          onClick={onReset}
          className="border-border hover:border-destructive text-text-muted hover:text-destructive"
          data-testid="reset-wizard-btn"
        >
          <RotateCcw className="w-4 h-4 mr-2" />
          Start Over
        </Button>

        <Button
          onClick={handleNext}
          className="bg-primary text-white hover:bg-primary/90 font-heading uppercase"
          data-testid="next-step-btn"
        >
          {currentStep === steps.length - 1 ? (
            <>
              <Check className="w-4 h-4 mr-2" />
              Complete
            </>
          ) : (
            <>
              Next
              <ChevronRight className="w-4 h-4 ml-2" />
            </>
          )}
        </Button>
      </div>

      {/* Step list (collapsible) */}
      <details className="group">
        <summary className="flex items-center gap-2 cursor-pointer text-text-muted hover:text-white transition-colors">
          <span className="font-heading text-sm uppercase tracking-wide">
            View All Steps
          </span>
          <ChevronRight className="w-4 h-4 group-open:rotate-90 transition-transform" />
        </summary>
        <div className="mt-4 space-y-2 pl-4 border-l border-border">
          {steps.map((s, index) => (
            <button
              key={index}
              onClick={() => setCurrentStep(index)}
              className={cn(
                "w-full text-left p-3 flex items-center gap-3 transition-colors",
                index === currentStep 
                  ? "bg-surface border-l-2 border-l-primary -ml-[1px]" 
                  : "hover:bg-surface/50"
              )}
            >
              <div className={cn(
                "w-6 h-6 flex items-center justify-center font-mono text-xs",
                completedSteps.includes(index) 
                  ? "bg-success text-black" 
                  : index === currentStep 
                    ? "bg-primary text-white"
                    : "bg-surface-highlight text-text-muted"
              )}>
                {completedSteps.includes(index) ? (
                  <Check className="w-3 h-3" />
                ) : (
                  s.step || index + 1
                )}
              </div>
              <span className={cn(
                "text-sm line-clamp-1",
                index === currentStep ? "text-white" : "text-text-secondary"
              )}>
                {s.instruction}
              </span>
            </button>
          ))}
        </div>
      </details>
    </div>
  );
};

export default RepairWizard;
