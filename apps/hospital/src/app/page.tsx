export default function HospitalHomePage() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-3xl font-bold">OCAIS V2</h1>
        <p className="text-slate-600 mt-2">Hospital Portal - Foundation</p>
        <p className="text-sm text-slate-500 mt-4">
          Secure access to your account.
        </p>
        <a className="mt-4 inline-block rounded-lg bg-teal-800 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700" href="/login">Sign in</a>
      </div>
    </main>
  );
}