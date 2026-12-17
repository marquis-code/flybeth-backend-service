import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/**
 * Outbox log for outgoing email. Booking-related emails are tagged with a
 * category/bookingId/pnr so staff can see exactly what was sent for each
 * booking (confirmations, admin alerts, ticket notices) inside the admin.
 */
@Schema({ timestamps: true, collection: 'email_logs' })
export class EmailLog {
  @Prop({ required: true, index: true })
  to: string;

  @Prop({ required: true })
  subject: string;

  @Prop({ default: '' })
  category: string;

  @Prop({ default: '' })
  kind: string;

  @Prop({ default: '' })
  status: string;

  @Prop({ default: '' })
  provider: string;

  @Prop({ default: '' })
  error: string;

  @Prop({ default: '' })
  bookingId: string;

  @Prop({ default: '' })
  pnr: string;

  @Prop({ default: '' })
  html: string;
}
export const EmailLogSchema = SchemaFactory.createForClass(EmailLog);
export type EmailLogDocument = EmailLog & Document;

EmailLogSchema.index({ createdAt: -1 });
EmailLogSchema.index({ pnr: 1 });
EmailLogSchema.index({ category: 1, createdAt: -1 });
