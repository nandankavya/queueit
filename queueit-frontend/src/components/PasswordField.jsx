import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordField(props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <div className="secret">
    <input {...props} type={visible ? 'text' : 'password'} />
    <button type="button" aria-label={visible ? 'Hide password' : 'Show password'}
      onClick={() => setVisible(!visible)}><Icon size={18}/></button>
  </div>;
}
