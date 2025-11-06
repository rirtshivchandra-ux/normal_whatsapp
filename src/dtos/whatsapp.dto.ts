export class ConnectWhatsAppDto {
  userId!: string;
}

export class SendMessageDto {
  phone!: string;
  message!: string;
}

export class WhatsAppAccountResponseDto {
  id!: string;
  userId!: string;
  phoneNumber?: string;
  waUserId?: string;
  status!: string;
  qrCode?: string;
}