import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import { createDemoClass } from './demo';

/** “Try a demo class”, on Home and in Classes: makes it and opens it. `step` says what is happening ('' when nothing is). */
export function useDemoClass(onError: (say: string) => void) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState('');
  const make = async () => {
    if (!user || step) return;
    onError('');
    setStep('Making the class');
    try {
      const { classId } = await createDemoClass(user.uid, setStep, user.displayName);
      navigate(`/class/${classId}`);
    } catch (e) {
      console.error(e);
      onError('We couldn’t make the demo class. Try again in a moment.');
    } finally {
      setStep('');
    }
  };
  return { step, make };
}
