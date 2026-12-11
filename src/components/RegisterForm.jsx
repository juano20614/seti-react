import { useState } from 'react';

const API_REGISTER_URL = 'http://localhost:3000/register';

export default function RegisterForm({ onRegisterSuccess, onAlert }) {
  const [formData, setFormData] = useState({
    name: '',
    doc: '',
    email: '',
    phone: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    // Si es el celular: solo permite números y máximo 10 dígitos
    if (name === 'phone') {
      const onlyNumbers = value.replace(/\D/g, '').slice(0, 10);
      setFormData((prev) => ({ ...prev, phone: onlyNumbers }));
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const trimmedEmail = formData.email.trim();

    // Validación extra antes de enviar
    if (!trimmedEmail.includes('@')) {
      onAlert('El correo electrónico debe contener un "@".', 'error');
      return;
    }

    if (formData.phone.length !== 10) {
      onAlert('El número de celular debe tener exactamente 10 dígitos.', 'error');
      return;
    }

    setIsLoading(true);

    // Llaves alineadas con req.body del controller
    const payload = {
      nombreCompleto: formData.name.trim(),
      documentoIdentidad: formData.doc.trim(),
      email: trimmedEmail,
      numeroCelular: formData.phone.trim(),
      contrasenia: formData.password,
    };

    try {
      const response = await fetch(API_REGISTER_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const errorMsg = data?.message || data?.mensaje || 'No se pudo completar el registro.';
        throw new Error(errorMsg);
      }

      onAlert(`¡Cuenta creada con éxito para ${formData.name}! Inicia sesión.`, 'success');

      setTimeout(() => {
        onRegisterSuccess();
      }, 1200);
    } catch (error) {
      onAlert(error.message || 'Error de conexión con el servidor.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="form-group">
        <label htmlFor="reg-name">Nombre Completo</label>
        <input
          id="reg-name"
          name="name"
          type="text"
          placeholder="Juan Gómez"
          value={formData.name}
          onChange={handleChange}
          required
          disabled={isLoading}
        />
      </div>

      <div className="form-group">
        <label htmlFor="reg-doc">Documento de Identidad</label>
        <input
          id="reg-doc"
          name="doc"
          type="text"
          placeholder="1094888777"
          value={formData.doc}
          onChange={handleChange}
          required
          disabled={isLoading}
        />
      </div>

      <div className="form-group">
        <label htmlFor="reg-email">Correo Electrónico</label>
        <input
          id="reg-email"
          name="email"
          type="email"
          pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$"
          title="Ingresa un correo válido que incluya @ y un dominio (ej. usuario@dominio.com)"
          placeholder="usuario@armenia.gov.co"
          value={formData.email}
          onChange={handleChange}
          required
          disabled={isLoading}
        />
      </div>

      <div className="form-group">
        <label htmlFor="reg-phone">Número de Celular</label>
        <input
          id="reg-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          pattern="[0-9]{10}"
          minLength={10}
          maxLength={10}
          title="Debe contener exactamente 10 números"
          placeholder="3001234567"
          value={formData.phone}
          onChange={handleChange}
          required
          disabled={isLoading}
        />
      </div>

      <div className="form-group">
        <label htmlFor="reg-password">Contraseña</label>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <input
            id="reg-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Mínimo 8 caracteres"
            minLength={8}
            value={formData.password}
            onChange={handleChange}
            required
            disabled={isLoading}
            style={{ width: '100%', paddingRight: '4.5rem' }}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={isLoading}
            style={{
              position: 'absolute',
              right: '0.6rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: '600',
              color: '#555',
            }}
          >
            {showPassword ? 'Ocultar' : 'Ver'}
          </button>
        </div>
      </div>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? 'Creando cuenta...' : 'Crear Cuenta Pasajero'}
      </button>
    </form>
  );
}