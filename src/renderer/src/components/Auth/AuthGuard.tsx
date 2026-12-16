import { useEffect, type ReactNode } from 'react'
import { useAuth } from '../../context/AuthContext'
import { SignInOrClaim } from './OwnerClaim'
import { ClinicSetupWizard } from './ClinicSetupWizard'
import { MfaGate } from './MfaGate'
import { Loader2 } from 'lucide-react'
import wivoLogo from '../../assets/Wivo Logo.png'
import { clearClaimPending } from '../../lib/ownerClaim'
import { firstLoadPending } from '../../lib/firstScreen'
import { FirstScreen } from '../FirstScreen'

interface AuthGuardProps {
  children: ReactNode
}

export function AuthGuard({ children }: AuthGuardProps) {
  const { status, needsClinicSetup } = useAuth()

  // Someone signed in: whatever the owner claim was waiting to ask (lib/ownerClaim) is settled on this computer.
  useEffect(() => { if (status === 'authenticated') clearClaimPending() }, [status])

  if (status === 'loading') {
    // The desktop's first load: the splash is the loader (lib/firstScreen).
    if (firstLoadPending()) return <div className="fixed inset-0 bg-nav-bg" />
    return (
      <div className="fixed inset-0 bg-nav-bg flex flex-col items-center justify-center gap-4">
        <img src={wivoLogo} alt="Wivo" className="w-16 h-16 rounded-xl" />
        <Loader2 size={24} className="text-accent animate-spin" />
      </div>
    )
  }

  // The sign-in, or "Create the owner account" for a clinic just connected that has no owner yet (OwnerClaim).
  if (status === 'none') {
    return <SignInOrClaim />
  }

  // The second factor comes before anything else, the clinic setup included.
  return <MfaGate>{needsClinicSetup ? <><FirstScreen /><ClinicSetupWizard /></> : children}</MfaGate>
}
