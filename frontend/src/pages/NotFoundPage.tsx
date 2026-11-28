import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Button, Logo } from '../components/ui'

export function NotFoundPage() {
  const navigate = useNavigate()

  return (
    <div className="auth-page">
      <div className="auth-card auth-card--center">
        <div className="auth-card__logo">
          <Logo />
        </div>
        <div className="auth-card__icon auth-card__icon--spaced">
          <Icon name="sun" size={26} />
        </div>
        <h1 className="auth-card__title">Page not found</h1>
        <p className="auth-card__copy">
          The page you are looking for does not exist or may have been moved.
        </p>
        <Button className="button--full" onClick={() => navigate('/')}>
          Back to FlexTime
        </Button>
      </div>
    </div>
  )
}
