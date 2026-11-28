import {
  Archive,
  ArrowLeft,
  Bike,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clapperboard,
  Clock3,
  Coffee,
  Copy,
  Dices,
  Footprints,
  Gamepad2,
  Heart,
  Landmark,
  LayoutGrid,
  Leaf,
  Link2,
  LockKeyhole,
  LogOut,
  Martini,
  MessageCircle,
  MoreHorizontal,
  Mountain,
  Plus,
  Sparkles,
  Sun,
  UtensilsCrossed,
  Users,
  Volleyball,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react'

const icons = {
  calendar: CalendarDays,
  grid: LayoutGrid,
  people: Users,
  plus: Plus,
  arrow: ChevronRight,
  back: ArrowLeft,
  down: ChevronDown,
  check: Check,
  close: X,
  clock: Clock3,
  link: Link2,
  copy: Copy,
  lock: LockKeyhole,
  tennis: CircleDot,
  coffee: Coffee,
  mountain: Mountain,
  run: Footprints,
  drinks: Martini,
  food: UtensilsCrossed,
  dice: Dices,
  bike: Bike,
  heart: Heart,
  sun: Sun,
  museum: Landmark,
  film: Clapperboard,
  chat: MessageCircle,
  logout: LogOut,
  leaf: Leaf,
  archive: Archive,
  more: MoreHorizontal,
  waves: Waves,
  game: Gamepad2,
  ball: Volleyball,
  spark: Sparkles,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof icons

export type IconProps = {
  name: IconName | (string & {})
  size?: number
  className?: string
}

export function Icon({ name, size = 20, className = '' }: IconProps) {
  const Component = icons[name as IconName] ?? Sparkles

  return (
    <Component
      size={size}
      strokeWidth={1.65}
      aria-hidden="true"
      className={`icon ${className}`.trim()}
    />
  )
}
