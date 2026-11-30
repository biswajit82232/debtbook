type Props = {
  className?: string
}

export function Logo({ className = 'brand-mark' }: Props) {
  return <img className={className} src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" />
}
