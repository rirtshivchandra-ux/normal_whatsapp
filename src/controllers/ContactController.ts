import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Contact } from "../models/Contact";
import { Repository } from "typeorm";

export class ContactController {
  private contactRepository: Repository<Contact>;

  constructor() {
    this.contactRepository = AppDataSource.getRepository(Contact);
  }

  /** ✅ Get all contacts for user */
  async getContacts(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { search, limit = '50', offset = '0' } = req.query;

      const queryBuilder = this.contactRepository.createQueryBuilder('contact')
        .where('contact.userId = :userId', { userId });

      // Apply search filter
      if (search) {
        queryBuilder.andWhere(
          '(contact.name ILIKE :search OR contact.phoneNumber ILIKE :search OR contact.pushName ILIKE :search)',
          { search: `%${search}%` }
        );
      }

      // Apply pagination
      queryBuilder
        .orderBy('contact.name', 'ASC')
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));

      const contacts = await queryBuilder.getMany();
      const total = await queryBuilder.getCount();

      res.status(200).json({
        success: true,
        message: "Contacts retrieved successfully",
        data: contacts,
        pagination: {
          total,
          limit: parseInt(limit as string),
          offset: parseInt(offset as string),
          hasMore: total > parseInt(offset as string) + contacts.length
        }
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get single contact */
  async getContact(req: Request, res: Response): Promise<void> {
    try {
      const { userId, contactId } = req.params;
      
      const contact = await this.contactRepository.findOne({
        where: { id: contactId, userId }
      });

      if (!contact) {
        res.status(404).json({
          success: false,
          message: "Contact not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Contact retrieved successfully",
        data: contact,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Update contact */
  async updateContact(req: Request, res: Response): Promise<void> {
    try {
      const { userId, contactId } = req.params;
      const updates = req.body;

      const contact = await this.contactRepository.findOne({
        where: { id: contactId, userId }
      });

      if (!contact) {
        res.status(404).json({
          success: false,
          message: "Contact not found",
        });
        return;
      }

      // Update allowed fields
      const allowedFields = ['name', 'labels', 'isBlocked'];
      for (const field of allowedFields) {
        if (updates[field] !== undefined) {
          (contact as any)[field] = updates[field];
        }
      }

      const updatedContact = await this.contactRepository.save(contact);

      res.status(200).json({
        success: true,
        message: "Contact updated successfully",
        data: updatedContact,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Add label to contact */
  async addLabel(req: Request, res: Response): Promise<void> {
    try {
      const { userId, contactId } = req.params;
      const { label } = req.body;

      if (!label) {
        res.status(400).json({
          success: false,
          message: "Label is required",
        });
        return;
      }

      const contact = await this.contactRepository.findOne({
        where: { id: contactId, userId }
      });

      if (!contact) {
        res.status(404).json({
          success: false,
          message: "Contact not found",
        });
        return;
      }

      contact.addLabel(label);
      await this.contactRepository.save(contact);

      res.status(200).json({
        success: true,
        message: "Label added successfully",
        data: contact,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Remove label from contact */
  async removeLabel(req: Request, res: Response): Promise<void> {
    try {
      const { userId, contactId } = req.params;
      const { label } = req.body;

      if (!label) {
        res.status(400).json({
          success: false,
          message: "Label is required",
        });
        return;
      }

      const contact = await this.contactRepository.findOne({
        where: { id: contactId, userId }
      });

      if (!contact) {
        res.status(404).json({
          success: false,
          message: "Contact not found",
        });
        return;
      }

      contact.removeLabel(label);
      await this.contactRepository.save(contact);

      res.status(200).json({
        success: true,
        message: "Label removed successfully",
        data: contact,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get contacts by label */
  async getContactsByLabel(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { label } = req.query;

      if (!label) {
        res.status(400).json({
          success: false,
          message: "Label parameter is required",
        });
        return;
      }

      const contacts = await this.contactRepository
        .createQueryBuilder('contact')
        .where('contact.userId = :userId', { userId })
        .andWhere('contact.labels @> :label', { label: JSON.stringify([label]) })
        .orderBy('contact.name', 'ASC')
        .getMany();

      res.status(200).json({
        success: true,
        message: "Contacts retrieved successfully",
        data: contacts,
        count: contacts.length
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}