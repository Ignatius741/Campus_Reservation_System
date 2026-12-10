export default function Avatar({ profile }) {
  const ini = (profile?.full_name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : ini
}
