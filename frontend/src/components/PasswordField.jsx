import { useState } from 'react';
import { Eye, EyeClosed } from 'lucide-react';

function PasswordField({
  value, onChange, placeholder = 'password', name = 'password', required = true,
}) {
  const [show, setShow] = useState(false);
  const type = show ? 'text' : 'password';

  return (
    <div className="password-wrapper">
    <input
        type={show ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required
    />
    <button
        type="button"
        className="toggle-visibility"
        onClick={() => setShow(!show)}
        aria-label={show ? "Hide password" : "Show password"}
    >
        {show ? <EyeClosed /> : <Eye />}
    </button>
    </div>

  );
}



export default PasswordField;

