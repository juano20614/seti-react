import { useState } from 'react';

const API_REGISTER_URL = 'http://localhost:3000/api/register';

export default function RegisterForm({ onRegisterSuccess, onAlert }) {
  const [formData, setFormData] = useState({
    name: '',
    doc: '',
    email: '',
    phone: '',
    password: '',
  });
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);


    const payload = {
      nombre: formData.nombreCompleto,   
      documento: formData.documentoIdentidad,  
      correo: formData.email,   
      telefono: formData.numeroCelular,   
      password: formData.contrasenia,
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
        // Toma el mensaje de error que devuelva tu backend o uno por defecto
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
          placeholder="3001234567"
          value={formData.phone}
          onChange={handleChange}
          required
          disabled={isLoading}
        />
      </div>

      <div className="form-group">
        <label htmlFor="reg-password">Contraseña</label>
        <input
          id="reg-password"
          name="password"
          type="password"
          placeholder="Mínimo 8 caracteres"
          minLength={8}
          value={formData.password}
          onChange={handleChange}
          required
          disabled={isLoading}
        />
      </div>

      <button type="submit" className="btn-primary" disabled={isLoading}>
        {isLoading ? 'Creando cuenta...' : 'Crear Cuenta Pasajero'}
      </button>
    </form>
  );
}