'use client';

import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '@/lib/auth';
import { useDialog } from '@/components/ui/DialogProvider';

interface GoogleAuthButtonProps {
  onSuccess?: () => void;
  onError?: (err?: any) => void;
}

export function GoogleAuthButton({ onSuccess, onError }: GoogleAuthButtonProps) {
  const { loginWithCredential } = useAuth();
  const { showAlert } = useDialog();

  return (
    <div className="flex justify-center w-full my-2">
      <GoogleLogin
        onSuccess={async (credentialResponse) => {
          if (credentialResponse.credential) {
            const ok = await loginWithCredential(credentialResponse.credential);
            if (ok) {
              onSuccess?.();
            } else {
              await showAlert({
                title: 'Đăng nhập thất bại',
                message: 'Không thể xác thực tài khoản Google. Vui lòng thử lại!',
                variant: 'danger',
              });
              onError?.();
            }
          }
        }}
        onError={() => {
          console.error('Google Sign-In failed');
          showAlert({
            title: 'Lỗi kết nối Google',
            message:
              'Không thể kết nối đến tài khoản Google. Vui lòng kiểm tra lại cấu hình Client ID và Authorized Origins.',
            variant: 'danger',
          });
          onError?.();
        }}
        useOneTap={false}
        theme="outline"
        size="large"
        shape="rectangular"
        text="signin_with"
      />
    </div>
  );
}
