import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../hooks/useAuth';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import { getDefaultRouteForRole } from '../utils/constants';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters')
});

const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
      password: ''
    }
  });

  const onSubmit = async (values) => {
    setError('');
    try {
      const response = await login(values);
      navigate(location.state?.from || getDefaultRouteForRole(response?.user?.role), { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please check your email and password.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 transition hover:text-slate-900">
          ← Back to home
        </Link>
        <span className="text-xs font-medium text-slate-400">by Digit Nepal</span>
      </div>

      <main className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-5">
            <img src="/digit-nepal/mark-light.png" alt="Digit Nepal" className="h-9 w-9 rounded-lg object-cover ring-1 ring-slate-200" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Digit Restaurant POS</p>
              <p className="text-xs text-slate-500">by Digit Nepal</p>
            </div>
          </div>

          <div>
            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">Sign in</h1>
              <p className="mt-1 text-sm text-slate-500">
                Use your staff or restaurant account to open the workspace.
              </p>
            </div>

          <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
            <Input
              label="Email"
              type="email"
              placeholder="name@restaurant.com"
              autoComplete="email"
              {...register('email')}
              error={errors.email?.message}
            />
            <Input
              label="Password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              {...register('password')}
              error={errors.password?.message}
            />

            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            ) : null}

            <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            Need an account? Contact your restaurant administrator.
          </p>
          </div>
        </div>
      </main>

      <footer className="text-center text-xs text-slate-400">
        Digit Restaurant Management System · by Digit Nepal
      </footer>
    </div>
  );
};

export default LoginPage;
