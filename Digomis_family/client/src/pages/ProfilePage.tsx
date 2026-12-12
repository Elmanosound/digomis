import { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { useAuthStore } from '../stores/authStore';
import { portalUrl } from '../config/session';
import toast from 'react-hot-toast';

export function ProfilePage() {
  const { user, updateProfile } = useAuthStore();
  const [phone, setPhone] = useState(user?.phone || '');

  const handleSave = async () => {
    try {
      await updateProfile({ phone: phone.trim() || null });
      toast.success('Profil mis a jour');
    } catch {
      toast.error('Erreur');
    }
  };

  return (
    <div className="max-w-lg mx-auto">
      <h2 className="text-2xl font-bold mb-6">Mon Profil</h2>

      <div className="card p-4 sm:p-6">
        <div className="flex items-center gap-4 mb-6">
          <Avatar name={`${user?.firstName} ${user?.lastName}`} src={user?.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="font-semibold">{user?.firstName} {user?.lastName}</p>
            <p className="truncate text-sm text-gray-500">{user?.email}</p>
          </div>
        </div>

        <div className="space-y-4">
          <Input label="Telephone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+33 6 12 34 56 78" />
          <Button onClick={handleSave} className="w-full">
            <Save className="w-4 h-4 mr-2" /> Enregistrer
          </Button>
          <p className="text-sm text-gray-500">
            Le nom, l'email et le mot de passe sont ceux du compte Digomis :{' '}
            <a href={portalUrl()} className="text-primary-600 hover:underline">les gerer dans le portail</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
