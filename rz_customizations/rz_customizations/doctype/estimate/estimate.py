# Copyright (c) 2024, Frappe Technologies and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import flt

class Estimate(Document):
    def validate(self):
        self.calculate_totals()
        
    def calculate_totals(self):
        """Calculate totals for estimate"""
        total_cost = 0
        total_margin = 0
        total_price = 0
        
        for item in self.items:
            # Calculate total cost
            item.estimated_total_cost = flt(item.qty) * flt(item.estimated_unit_cost)
            
            # Calculate margin
            if item.margin_percentage:
                item.margin_amount = flt(item.estimated_total_cost) * flt(item.margin_percentage) / 100
            elif self.margin_percentage:
                item.margin_percentage = self.margin_percentage
                item.margin_amount = flt(item.estimated_total_cost) * flt(self.margin_percentage) / 100
            else:
                item.margin_amount = 0
                
            # Calculate rate and amount
            item.rate = flt(item.estimated_unit_cost) + (flt(item.margin_amount) / flt(item.qty) if item.qty else 0)
            item.amount = flt(item.estimated_total_cost) + flt(item.margin_amount)
            
            # Add to totals
            total_cost += flt(item.estimated_total_cost)
            total_margin += flt(item.margin_amount)
            total_price += flt(item.amount)
        
        self.total_estimated_cost = total_cost
        self.total_margin_amount = total_margin
        self.total_estimated_price = total_price
    
    def on_submit(self):
        self.status = "Submitted"
        
    def on_cancel(self):
        self.status = "Cancelled"

@frappe.whitelist()
def make_quotation(source_name, target_doc=None):
    """Create Quotation from Estimate"""
    from frappe.model.mapper import get_mapped_doc
    
    def set_missing_values(source, target):
        target.quotation_to = "Customer"
        target.run_method("set_missing_values")
        target.run_method("calculate_taxes_and_totals")
        
    def update_item(source_doc, target_doc, source_parent):
        target_doc.qty = source_doc.qty
        target_doc.rate = source_doc.rate
        
    doclist = get_mapped_doc(
        "Estimate",
        source_name,
        {
            "Estimate": {
                "doctype": "Quotation",
                "field_map": {
                    "transaction_date": "transaction_date",
                    "valid_till": "valid_till",
                    "customer": "party_name",
                    "notes": "terms"
                },
                "validation": {
                    "docstatus": ["=", 1]
                }
            },
            "Estimate Item": {
                "doctype": "Quotation Item",
                "field_map": {
                    "rate": "rate",
                    "qty": "qty",
                    "uom": "uom"
                },
                "postprocess": update_item
            }
        },
        target_doc,
        set_missing_values
    )
    
    # Update estimate with quotation reference
    estimate = frappe.get_doc("Estimate", source_name)
    estimate.db_set("quotation", doclist.name)
    estimate.db_set("status", "Quotation Created")
    
    return doclist
