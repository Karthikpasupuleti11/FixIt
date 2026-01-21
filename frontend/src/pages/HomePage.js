import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Scan, Cpu, FileText, Wrench, Upload, ArrowRight, 
  RefreshCw, AlertTriangle, Check, ChevronDown
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { VideoRecorder } from '../components/features/VideoRecorder';
import { AnalysisResult } from '../components/features/AnalysisResult';
import { RepairWizard } from '../components/features/RepairWizard';
import { SafetyGate } from '../components/features/SafetyGate';
import { api } from '../lib/api';
import { toast } from 'sonner';
import { cn } from '../lib/utils';

const STEPS = {
  UPLOAD: 'upload',
  ANALYZING: 'analyzing',
  DEVICE_IDENTIFIED: 'device_identified',
  MANUAL_OPTION: 'manual_option',
  DIAGNOSING: 'diagnosing',
  RESULTS: 'results',
  REPAIR: 'repair',
  COMPLETE: 'complete',
};

export default function HomePage() {
  const [currentStep, setCurrentStep] = useState(STEPS.UPLOAD);
  const [sessionId, setSessionId] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [diagnosis, setDiagnosis] = useState(null);
  const [safetyCheck, setSafetyCheck] = useState(null);
  const [repairSteps, setRepairSteps] = useState([]);
  const [showSafetyGate, setShowSafetyGate] = useState(false);
  const [processingMessage, setProcessingMessage] = useState('');

  const handleVideoCapture = useCallback(async (file) => {
    try {
      setIsProcessing(true);
      setProcessingMessage('Creating session...');

      // Create session
      const session = await api.createSession();
      setSessionId(session.id);

      // Upload video
      setProcessingMessage('Uploading video...');
      await api.uploadVideo(session.id, file);

      // Analyze device
      setCurrentStep(STEPS.ANALYZING);
      setProcessingMessage('AI is analyzing your device...');
      const deviceResult = await api.analyzeDevice(session.id);
      setDeviceInfo(deviceResult);
      
      setCurrentStep(STEPS.DEVICE_IDENTIFIED);
      toast.success('Device identified successfully!');
      
    } catch (error) {
      console.error('Error processing video:', error);
      toast.error(error.response?.data?.detail || 'Failed to process video');
      setCurrentStep(STEPS.UPLOAD);
    } finally {
      setIsProcessing(false);
      setProcessingMessage('');
    }
  }, []);

  const handleFileUpload = handleVideoCapture;

  const handleManualUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !sessionId) return;

    try {
      setIsProcessing(true);
      setProcessingMessage('Uploading manual...');
      await api.uploadManual(sessionId, file);
      toast.success('Manual uploaded successfully!');
      await runDiagnosis();
    } catch (error) {
      console.error('Error uploading manual:', error);
      toast.error('Failed to upload manual');
      setIsProcessing(false);
    }
  };

  const handleSkipManual = async () => {
    await runDiagnosis();
  };

  const runDiagnosis = async () => {
    if (!sessionId) return;

    try {
      setCurrentStep(STEPS.DIAGNOSING);
      setIsProcessing(true);
      setProcessingMessage('Running expert diagnosis...');
      
      // Run diagnosis
      const diagnosisResult = await api.diagnose(sessionId);
      setDiagnosis(diagnosisResult);

      // Run safety check
      setProcessingMessage('Evaluating safety...');
      const safetyResult = await api.safetyCheck(sessionId);
      setSafetyCheck(safetyResult);

      setCurrentStep(STEPS.RESULTS);
      toast.success('Diagnosis complete!');
      
    } catch (error) {
      console.error('Error during diagnosis:', error);
      toast.error(error.response?.data?.detail || 'Diagnosis failed');
    } finally {
      setIsProcessing(false);
      setProcessingMessage('');
    }
  };

  const handleProceedToRepair = () => {
    if (safetyCheck?.repair_allowed) {
      setShowSafetyGate(true);
    } else {
      toast.error('Repair not allowed due to safety concerns');
    }
  };

  const handleSafetyConfirm = async () => {
    setShowSafetyGate(false);
    
    if (!sessionId) return;

    try {
      setIsProcessing(true);
      setProcessingMessage('Generating repair steps...');
      
      const stepsResult = await api.generateRepairSteps(sessionId);
      
      if (stepsResult.error) {
        toast.error(stepsResult.error);
        return;
      }
      
      setRepairSteps(stepsResult.steps || []);
      setCurrentStep(STEPS.REPAIR);
      toast.success('Repair steps ready!');
      
    } catch (error) {
      console.error('Error generating repair steps:', error);
      toast.error('Failed to generate repair steps');
    } finally {
      setIsProcessing(false);
      setProcessingMessage('');
    }
  };

  const handleReset = () => {
    setCurrentStep(STEPS.UPLOAD);
    setSessionId(null);
    setDeviceInfo(null);
    setDiagnosis(null);
    setSafetyCheck(null);
    setRepairSteps([]);
    setIsProcessing(false);
    setProcessingMessage('');
  };

  const handleRepairComplete = () => {
    setCurrentStep(STEPS.COMPLETE);
    toast.success('Congratulations! Repair completed!');
  };

  return (
    <div className="min-h-screen bg-background grid-pattern">
      {/* Header */}
      <header className="border-b border-border bg-surface/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary flex items-center justify-center">
                <Wrench className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-heading text-xl font-bold uppercase tracking-tight text-white">
                  FIXIT.AI
                </h1>
                <span className="font-mono text-xs text-text-muted">
                  Point. Scan. Fix.
                </span>
              </div>
            </div>

            {sessionId && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
                className="border-border hover:border-primary"
                data-testid="new-session-btn"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                New Session
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Progress indicator */}
      {currentStep !== STEPS.UPLOAD && (
        <div className="bg-surface border-b border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
            <div className="flex items-center gap-2 overflow-x-auto">
              {[
                { key: 'upload', label: 'Upload', icon: Upload },
                { key: 'analyze', label: 'Analyze', icon: Scan },
                { key: 'diagnose', label: 'Diagnose', icon: Cpu },
                { key: 'repair', label: 'Repair', icon: Wrench },
              ].map((step, index) => {
                const isActive = 
                  (step.key === 'upload' && currentStep === STEPS.UPLOAD) ||
                  (step.key === 'analyze' && [STEPS.ANALYZING, STEPS.DEVICE_IDENTIFIED, STEPS.MANUAL_OPTION].includes(currentStep)) ||
                  (step.key === 'diagnose' && [STEPS.DIAGNOSING, STEPS.RESULTS].includes(currentStep)) ||
                  (step.key === 'repair' && [STEPS.REPAIR, STEPS.COMPLETE].includes(currentStep));
                
                const isPast = 
                  (step.key === 'upload') ||
                  (step.key === 'analyze' && [STEPS.DIAGNOSING, STEPS.RESULTS, STEPS.REPAIR, STEPS.COMPLETE].includes(currentStep)) ||
                  (step.key === 'diagnose' && [STEPS.REPAIR, STEPS.COMPLETE].includes(currentStep));

                return (
                  <React.Fragment key={step.key}>
                    <div className={cn(
                      "flex items-center gap-2 px-3 py-1.5 whitespace-nowrap",
                      isActive ? "text-primary" : isPast ? "text-success" : "text-text-muted"
                    )}>
                      {isPast && !isActive ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <step.icon className="w-4 h-4" />
                      )}
                      <span className="font-mono text-xs uppercase">{step.label}</span>
                    </div>
                    {index < 3 && (
                      <ArrowRight className="w-4 h-4 text-text-muted flex-shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <AnimatePresence mode="wait">
          {/* Upload step */}
          {currentStep === STEPS.UPLOAD && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              {/* Hero section */}
              <div className="text-center mb-12">
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/30 mb-6"
                >
                  <Scan className="w-4 h-4 text-primary" />
                  <span className="font-mono text-sm text-primary">AI-POWERED REPAIR</span>
                </motion.div>
                
                <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-bold uppercase tracking-tight text-white mb-4">
                  Point your camera at<br />
                  <span className="text-primary">anything broken</span>
                </h1>
                <p className="text-text-secondary text-lg max-w-2xl mx-auto">
                  If a human technician can diagnose it, Gemini 3 can guide you.
                  Record a video of your broken device and let AI do the rest.
                </p>
              </div>

              <VideoRecorder
                onVideoCapture={handleVideoCapture}
                onFileUpload={handleFileUpload}
                isProcessing={isProcessing}
              />
            </motion.div>
          )}

          {/* Analyzing step */}
          {currentStep === STEPS.ANALYZING && (
            <motion.div
              key="analyzing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-20"
            >
              <div className="relative w-32 h-32 mb-8">
                <div className="absolute inset-0 border-2 border-secondary/30 animate-pulse" />
                <div className="absolute inset-2 border border-secondary/50" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Scan className="w-12 h-12 text-secondary animate-pulse" />
                </div>
                <div className="scanning-beam" />
              </div>
              
              <h2 className="font-heading text-2xl font-bold uppercase text-white mb-2">
                ANALYZING
              </h2>
              <p className="text-text-secondary font-mono text-sm" data-testid="processing-message">
                {processingMessage || 'Processing...'}
              </p>
            </motion.div>
          )}

          {/* Device identified - Manual option */}
          {currentStep === STEPS.DEVICE_IDENTIFIED && (
            <motion.div
              key="device-identified"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-2xl mx-auto space-y-8"
            >
              {/* Device info summary */}
              <div className="bg-surface border border-success/30 p-6">
                <div className="flex items-center gap-3 mb-4">
                  <Check className="w-6 h-6 text-success" />
                  <span className="font-heading text-lg uppercase text-success">
                    Device Identified
                  </span>
                </div>
                
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <span className="font-mono text-xs text-text-muted block">TYPE</span>
                    <span className="text-white">{deviceInfo?.device_type || 'Unknown'}</span>
                  </div>
                  <div>
                    <span className="font-mono text-xs text-text-muted block">BRAND</span>
                    <span className="text-white">{deviceInfo?.brand || 'Unknown'}</span>
                  </div>
                  <div>
                    <span className="font-mono text-xs text-text-muted block">MODEL</span>
                    <span className="text-white font-mono">{deviceInfo?.model || 'Unknown'}</span>
                  </div>
                </div>
              </div>

              {/* Manual upload option */}
              <div className="text-center space-y-6">
                <div>
                  <h2 className="font-heading text-xl font-bold uppercase text-white mb-2">
                    ENHANCE DIAGNOSIS
                  </h2>
                  <p className="text-text-secondary text-sm">
                    Upload the service manual for more accurate repair guidance
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                  <label className="cursor-pointer">
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleManualUpload}
                      className="hidden"
                      data-testid="manual-upload-input"
                    />
                    <div className="flex items-center gap-2 px-6 py-3 bg-secondary text-black 
                                  font-heading uppercase hover:bg-secondary/90 transition-colors">
                      <FileText className="w-5 h-5" />
                      Upload Manual (PDF)
                    </div>
                  </label>

                  <span className="text-text-muted">or</span>

                  <Button
                    onClick={handleSkipManual}
                    variant="outline"
                    className="border-border hover:border-primary"
                    data-testid="skip-manual-btn"
                  >
                    Continue without manual
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Diagnosing step */}
          {currentStep === STEPS.DIAGNOSING && (
            <motion.div
              key="diagnosing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-20"
            >
              <div className="relative w-32 h-32 mb-8">
                <div className="absolute inset-0 border-2 border-primary/30" />
                <div className="absolute inset-2 border border-primary/50 animate-pulse" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Cpu className="w-12 h-12 text-primary animate-pulse" />
                </div>
              </div>
              
              <h2 className="font-heading text-2xl font-bold uppercase text-white mb-2">
                EXPERT DIAGNOSIS
              </h2>
              <p className="text-text-secondary font-mono text-sm">
                {processingMessage || 'AI is reasoning through the problem...'}
              </p>
            </motion.div>
          )}

          {/* Results step */}
          {currentStep === STEPS.RESULTS && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <AnalysisResult
                deviceInfo={deviceInfo}
                diagnosis={diagnosis}
                safetyCheck={safetyCheck}
              />

              {/* Action buttons */}
              <div className="flex justify-center gap-4">
                {safetyCheck?.repair_allowed ? (
                  <Button
                    onClick={handleProceedToRepair}
                    className="bg-primary text-white hover:bg-primary/90 font-heading uppercase px-8 py-6 text-lg"
                    disabled={isProcessing}
                    data-testid="proceed-repair-btn"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                        Generating Steps...
                      </>
                    ) : (
                      <>
                        <Wrench className="w-5 h-5 mr-2" />
                        Start Repair Guide
                      </>
                    )}
                  </Button>
                ) : (
                  <div className="text-center space-y-4">
                    <div className="flex items-center gap-2 text-warning">
                      <AlertTriangle className="w-5 h-5" />
                      <span className="font-heading uppercase">Repair Not Recommended</span>
                    </div>
                    <p className="text-text-secondary text-sm max-w-md">
                      Based on our safety analysis, this repair should be performed by a professional technician.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Repair wizard step */}
          {currentStep === STEPS.REPAIR && (
            <motion.div
              key="repair"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <RepairWizard
                steps={repairSteps}
                onComplete={handleRepairComplete}
                onReset={handleReset}
                safetyRisk={diagnosis?.safety_risk}
              />
            </motion.div>
          )}

          {/* Complete step */}
          {currentStep === STEPS.COMPLETE && (
            <motion.div
              key="complete"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex flex-col items-center justify-center py-20 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', delay: 0.2 }}
                className="w-24 h-24 bg-success flex items-center justify-center mb-8"
              >
                <Check className="w-12 h-12 text-black" />
              </motion.div>
              
              <h2 className="font-heading text-3xl font-bold uppercase text-white mb-4">
                REPAIR COMPLETE!
              </h2>
              <p className="text-text-secondary mb-8 max-w-md">
                Congratulations! You've successfully completed the repair. 
                Your device should now be working properly.
              </p>

              <Button
                onClick={handleReset}
                className="bg-primary text-white hover:bg-primary/90 font-heading uppercase"
                data-testid="start-new-btn"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Fix Another Device
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Safety gate modal */}
      <SafetyGate
        isOpen={showSafetyGate}
        onClose={() => setShowSafetyGate(false)}
        onConfirm={handleSafetyConfirm}
        safetyNotice={safetyCheck?.safety_notice}
        mode={safetyCheck?.mode}
        risk={diagnosis?.safety_risk}
      />

      {/* Footer */}
      <footer className="border-t border-border bg-surface/50 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="font-mono text-xs text-text-muted">
              FIXIT.AI © 2025 — AI-Powered Repair Assistant
            </span>
            <div className="flex items-center gap-4 text-text-muted text-xs">
              <span>Powered by Gemini 3</span>
              <span>•</span>
              <span>Safety First</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
