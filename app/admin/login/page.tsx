import { login } from "../actions";
export const metadata = { title: "Admin sign in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <form action={login} className="card mx-auto mt-16 max-w-sm space-y-3">
      <h2>Admin sign in</h2>
      {error && <p role="alert" className="text-red-700">Wrong email or password, or too many attempts.</p>}
      <label className="block"><span>Email</span><input name="email" type="email" required /></label>
      <label className="block"><span>Password</span><input name="password" type="password" required /></label>
      <button className="btn w-full">Sign in</button>
    </form>
  );
}
