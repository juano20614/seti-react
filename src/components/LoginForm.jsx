import { useState } from 'react';

const API_LOGIN_URL = 'http://localhost:3000/login';

export default function LoginForm({ onLoginSuccess, onBiometricLogin, onAlert }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      onAlert('Por favor ingresa tu correo y contraseña.', 'error');
      return;
    }

    setIsLoading(true);

    const payload = {
      email: trimmedEmail,
      contrasenia: password,
    };

    try {
      const response = await fetch(API_LOGIN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Necesario para recibir/enviar la cookie seti_token
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const errorMsg = data?.message || 'Correo o contraseña incorrectos.';
        throw new Error(errorMsg);
      }

      const userRole = data?.rol || 'pasajero';

      onAlert(
        data?.message || `¡Bienvenido! Sesión iniciada como ${userRole}.`,
        'success'
      );

      setTimeout(() => {
        onLoginSuccess({
          email: trimmedEmail,
          role: userRole,
        });
      }, 600);
    } catch (error) {
      onAlert(error.message || 'Error de conexión con el servidor.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="form-group">
        <label htmlFor="login-email">Correo</label>
        <input
          id="login-email"
          type="email"
          placeholder="ejemplo@correo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLoading}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="login-password">Contraseña</label>
        <input
          id="login-password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLoading}
          required
        />
      </div>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? 'Ingresando...' : 'Ingresar al Sistema'}
      </button>

      <button
        type="button"
        className="btn-biometric"
        onClick={onBiometricLogin}
        disabled={isLoading}
      >
        <span>📲</span> Acceso por Huella / Rostro
      </button>
    </form>
  );
}