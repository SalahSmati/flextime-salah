import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Button, Logo } from '../components/ui'

export function NotFoundPage() {
  const navigate = useNavigate()

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf8f5] p-6">
      <div className="w-full max-w-md rounded-xl border border-[#e4e5db] bg-white p-8 text-center">
        <div className="mx-auto w-fit">
          <Logo />
        </div>
        <div className="my-8 flex justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#edf0e3] text-[#71855a]">
            <Icon name="sun" size={26} />
          </span>
        </div>
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <p className="my-5 text-sm leading-relaxed text-[#74786d]">
          The page you are looking for does not exist or may have been moved.
        </p>
        <Button className="w-full" onClick={() => navigate('/')}>
          Back to FlexTime
        </Button>
      </div>
    </div>
  )
}
